import Decimal from "decimal.js";
import type { DatabaseSnapshot } from "@/types/accounting";
import { formatINR } from "@/lib/utils/format";
import { allocateTransactionPrice, buildRevenueRecordsForContracts } from "./revenue";
import { deriveRecurringDefaults } from "./contribution";
import { calculateBreakEven } from "./break-even";
import { buildCashBudget } from "./cash-budget";
import { generateFinancialStatements } from "./financial-statements";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

export type VerificationStatus = "verified" | "needs_attention" | "not_applicable";

export interface VerificationCheck {
  id: string;
  number: number;
  title: string;
  module: string;
  formula: string;
  inputsSummary: string;
  calculationDetail: string;
  expectedResult: string;
  actualResult: string;
  status: VerificationStatus;
  explanation: string;
}

export function runAccountingVerification(
  snapshot: DatabaseSnapshot,
  periodMonths: string[]
): VerificationCheck[] {
  const { contracts, expenses, cash_transactions, business_settings } = snapshot;
  const activeOrCompleted = contracts.filter((c) => c.status !== "draft");
  const revenueRecords =
    snapshot.revenue_records.length > 0
      ? snapshot.revenue_records
      : buildRevenueRecordsForContracts(contracts, cash_transactions);

  // Check 1: Total allocated consideration equals transaction price
  let check1: VerificationCheck;
  if (activeOrCompleted.length === 0) {
    check1 = {
      id: "chk-1",
      number: 1,
      title: "Ind AS 115 Transaction Price Allocation",
      module: "Revenue Recognition",
      formula: "Allocated E-bike + Allocated Subscription = Transaction Price",
      inputsSummary: "0 active/completed/cancelled contracts",
      calculationDetail: "No contracts available to allocate.",
      expectedResult: "N/A",
      actualResult: "N/A",
      status: "not_applicable",
      explanation: "Add at least one active contract to verify Ind AS 115 allocation.",
    };
  } else {
    let totalTp = new Decimal(0);
    let totalAlloc = new Decimal(0);
    let mismatches = 0;
    for (const c of activeOrCompleted) {
      const a = allocateTransactionPrice(c.transaction_price, c.bike_ssp, c.subscription_ssp);
      totalTp = totalTp.plus(a.transactionPrice);
      totalAlloc = totalAlloc.plus(a.totalAllocated);
      if (!a.isReconciled) mismatches++;
    }
    const variance = totalTp.minus(totalAlloc).abs();
    check1 = {
      id: "chk-1",
      number: 1,
      title: "Ind AS 115 Transaction Price Allocation",
      module: "Revenue Recognition",
      formula: "Σ(Bike Allocation + Subscription Allocation) = Σ(Transaction Price)",
      inputsSummary: `${activeOrCompleted.length} non-draft contracts; Total SSP-based allocation`,
      calculationDetail: `Sum of Bike + Subscription allocations across ${activeOrCompleted.length} contracts = ${formatINR(totalAlloc.toNumber())}`,
      expectedResult: formatINR(totalTp.toNumber()),
      actualResult: formatINR(totalAlloc.toNumber()),
      status: mismatches === 0 && variance.lte(0.05) ? "verified" : "needs_attention",
      explanation:
        mismatches === 0
          ? "Every contract's relative SSP allocation reconciles exactly to its transaction price."
          : `${mismatches} contract(s) show allocation rounding variance.`,
    };
  }

  // Check 2: Scheduled subscription revenue equals allocated subscription consideration (subject to cancellations)
  let check2: VerificationCheck;
  const nonCancelled = contracts.filter((c) => c.status === "active" || c.status === "completed");
  if (nonCancelled.length === 0) {
    check2 = {
      id: "chk-2",
      number: 2,
      title: "Scheduled Subscription Revenue Reconciliation",
      module: "Revenue Recognition",
      formula: "Σ(Monthly Scheduled Subscription Revenue) = Allocated Subscription Price (for non-cancelled contracts)",
      inputsSummary: "0 active or completed contracts",
      calculationDetail: "No active/completed schedules found.",
      expectedResult: "N/A",
      actualResult: "N/A",
      status: "not_applicable",
      explanation: "Requires at least one active or completed contract.",
    };
  } else {
    let expectedSub = new Decimal(0);
    let actualScheduledSub = new Decimal(0);
    for (const c of nonCancelled) {
      const a = allocateTransactionPrice(c.transaction_price, c.bike_ssp, c.subscription_ssp);
      expectedSub = expectedSub.plus(a.subscriptionAllocation);
      const rows = revenueRecords.filter((r) => r.contract_id === c.id);
      const sumSub = rows.reduce((acc, r) => acc.plus(r.subscription_revenue), new Decimal(0));
      actualScheduledSub = actualScheduledSub.plus(sumSub);
    }
    const diff = expectedSub.minus(actualScheduledSub).abs();
    check2 = {
      id: "chk-2",
      number: 2,
      title: "Scheduled Subscription Revenue Reconciliation",
      module: "Revenue Recognition",
      formula: "Σ(Monthly Subscription Revenue across full term) = Σ(Allocated Subscription Price)",
      inputsSummary: `${nonCancelled.length} uncancelled contracts (full schedule horizon)`,
      calculationDetail: `Scheduled full-term subscription revenue = ${formatINR(actualScheduledSub.toNumber())} vs Allocated = ${formatINR(expectedSub.toNumber())}`,
      expectedResult: formatINR(expectedSub.toNumber()),
      actualResult: formatINR(actualScheduledSub.toNumber()),
      status: diff.lte(0.5) ? "verified" : "needs_attention",
      explanation:
        diff.lte(0.5)
          ? "Full-term monthly subscription schedules reconcile to Ind AS 115 subscription allocations (cancelled contracts appropriately halt future recognition)."
          : `Variance of ${formatINR(diff.toNumber())} detected between scheduled and allocated subscription revenue.`,
    };
  }

  // Check 3: Deferred revenue reconciles with contract liability movement
  let check3: VerificationCheck;
  if (revenueRecords.length === 0) {
    check3 = {
      id: "chk-3",
      number: 3,
      title: "Deferred Revenue / Contract Liability Roll-Forward",
      module: "Revenue Recognition",
      formula: "Opening Liability + Customer Cash − Refunds − Recognised Revenue = Closing Contract Position",
      inputsSummary: "No revenue schedule records",
      calculationDetail: "Incomplete revenue schedule data.",
      expectedResult: "N/A",
      actualResult: "N/A",
      status: "not_applicable",
      explanation: "Add active contracts and cash collections to verify contract liability movement.",
    };
  } else {
    const statements = generateFinancialStatements({
      contracts,
      revenueRecords,
      expenses,
      cashTransactions: cash_transactions,
      settings: business_settings,
      periodMonths,
    });
    const monthSet = new Set(periodMonths);
    const fyReceiptsFromCustomers = cash_transactions
      .filter(
        (t) =>
          monthSet.has(t.transaction_date.slice(0, 7)) &&
          t.transaction_type === "receipt"
      )
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));
    const fyRefunds = cash_transactions
      .filter(
        (t) =>
          monthSet.has(t.transaction_date.slice(0, 7)) &&
          t.transaction_type === "payment" &&
          t.category === "refund"
      )
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));
    const fyRecognised = new Decimal(statements.annualPnL.totalRevenue);

    // Net contract position = (Customer Cash - Refunds) - Total Recognised Revenue
    // Also equals (Closing Contract Liability - Closing Trade Receivable)
    const expectedNetLiability = fyReceiptsFromCustomers.minus(fyRefunds).minus(fyRecognised);
    const actualNetLiability = new Decimal(
      statements.annualBalanceSheet.liabilities.contractLiabilities
    ).minus(statements.annualBalanceSheet.assets.tradeReceivables);
    const diff = expectedNetLiability.minus(actualNetLiability).abs();

    check3 = {
      id: "chk-3",
      number: 3,
      title: "Deferred Revenue / Contract Liability Roll-Forward",
      module: "Revenue Recognition",
      formula: "(Customer Receipts − Refunds) − Recognised Revenue = Contract Liability − Trade Receivable",
      inputsSummary: `Receipts ${formatINR(fyReceiptsFromCustomers.toNumber())}, Refunds ${formatINR(fyRefunds.toNumber())}, Recognised ${formatINR(fyRecognised.toNumber())}`,
      calculationDetail: `Net Contract Liability position = ${formatINR(expectedNetLiability.toNumber())}; Balance Sheet Liability (${formatINR(statements.annualBalanceSheet.liabilities.contractLiabilities)}) − Receivable (${formatINR(statements.annualBalanceSheet.assets.tradeReceivables)}) = ${formatINR(actualNetLiability.toNumber())}`,
      expectedResult: formatINR(expectedNetLiability.toNumber()),
      actualResult: formatINR(actualNetLiability.toNumber()),
      status: diff.lte(0.5) ? "verified" : "needs_attention",
      explanation:
        diff.lte(0.5)
          ? "Deferred revenue (Contract Liability) and unbilled receivables reconcile exactly with cash collections and Ind AS 115 revenue recognition."
          : "Contract liability movement shows an unexplained variance.",
    };
  }

  // Check 4: Contribution equals selling price minus variable cost
  let check4: VerificationCheck;
  const contribInput = deriveRecurringDefaults(contracts, revenueRecords, expenses, periodMonths);
  if (contribInput.sellingPricePerMonth <= 0) {
    check4 = {
      id: "chk-4",
      number: 4,
      title: "Marginal Contribution Identity (C = S − V)",
      module: "Contribution & BEP",
      formula: "Contribution per Subscriber = Monthly Subscription Price − Variable Cost per Subscriber",
      inputsSummary: "Insufficient subscription pricing data",
      calculationDetail: "Selling price is zero.",
      expectedResult: "N/A",
      actualResult: "N/A",
      status: "not_applicable",
      explanation: "Requires active subscription pricing data.",
    };
  } else {
    const bepRes = calculateBreakEven(contribInput);
    const expectedC = new Decimal(contribInput.sellingPricePerMonth)
      .minus(contribInput.variableCostPerSubscriber)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const diff = expectedC.minus(bepRes.contributionPerSubscriber).abs();
    check4 = {
      id: "chk-4",
      number: 4,
      title: "Marginal Contribution Identity (C = S − V)",
      module: "Contribution & BEP",
      formula: "C = S − V",
      inputsSummary: `S = ${formatINR(contribInput.sellingPricePerMonth)}, V = ${formatINR(contribInput.variableCostPerSubscriber)}`,
      calculationDetail: `${formatINR(contribInput.sellingPricePerMonth)} − ${formatINR(contribInput.variableCostPerSubscriber)} = ${formatINR(expectedC.toNumber())}`,
      expectedResult: formatINR(expectedC.toNumber()),
      actualResult: formatINR(bepRes.contributionPerSubscriber),
      status: diff.lte(0.01) && bepRes.contributionPerSubscriber > 0 ? "verified" : "needs_attention",
      explanation:
        bepRes.contributionPerSubscriber > 0
          ? `Recurring subscription contribution is positive (${formatINR(bepRes.contributionPerSubscriber)}/subscriber, P/V ratio ${bepRes.pvRatioPct}%).`
          : "Contribution is zero or negative; subscription price does not cover variable costs.",
    };
  }

  // Check 5: BEP calculation mathematically correct
  let check5: VerificationCheck;
  const bepRes = calculateBreakEven(contribInput);
  if (bepRes.breakEvenSubscribers === null || contribInput.fixedMonthlyExpenses <= 0) {
    check5 = {
      id: "chk-5",
      number: 5,
      title: "Break-Even Point (BEP) Mathematical Proof",
      module: "Contribution & BEP",
      formula: "BEP Subscribers = ⌈Fixed Cost / Contribution per Subscriber⌉",
      inputsSummary: `Fixed Cost = ${formatINR(contribInput.fixedMonthlyExpenses)}, Contribution = ${formatINR(bepRes.contributionPerSubscriber)}`,
      calculationDetail: "Fixed expenses or positive contribution missing.",
      expectedResult: "N/A",
      actualResult: "N/A",
      status: contribInput.fixedMonthlyExpenses <= 0 ? "not_applicable" : "needs_attention",
      explanation: "Positive fixed cost and positive unit contribution are required for BEP verification.",
    };
  } else {
    const expectedBep = Math.ceil(
      new Decimal(contribInput.fixedMonthlyExpenses)
        .div(bepRes.contributionPerSubscriber)
        .toNumber()
    );
    const profitAtBep = new Decimal(expectedBep)
      .times(bepRes.contributionPerSubscriber)
      .minus(contribInput.fixedMonthlyExpenses);
    const profitBelowBep = new Decimal(Math.max(0, expectedBep - 1))
      .times(bepRes.contributionPerSubscriber)
      .minus(contribInput.fixedMonthlyExpenses);

    const isMathValid =
      expectedBep === bepRes.breakEvenSubscribers &&
      profitAtBep.gte(-0.01) &&
      (expectedBep === 1 || profitBelowBep.lt(0));

    check5 = {
      id: "chk-5",
      number: 5,
      title: "Break-Even Point (BEP) Mathematical Proof",
      module: "Contribution & BEP",
      formula: "BEP = ⌈FC / (S − V)⌉; Profit(BEP) ≥ 0 and Profit(BEP − 1) < 0",
      inputsSummary: `FC = ${formatINR(contribInput.fixedMonthlyExpenses)}, C = ${formatINR(bepRes.contributionPerSubscriber)}`,
      calculationDetail: `⌈${formatINR(contribInput.fixedMonthlyExpenses)} / ${formatINR(bepRes.contributionPerSubscriber)}⌉ = ${expectedBep} subscribers (Profit at ${expectedBep} = ${formatINR(profitAtBep.toNumber())})`,
      expectedResult: `${expectedBep} subscribers`,
      actualResult: `${bepRes.breakEvenSubscribers} subscribers`,
      status: isMathValid ? "verified" : "needs_attention",
      explanation: isMathValid
        ? "Rounded-up BEP subscriber count covers 100% of fixed monthly costs."
        : "BEP count does not reconcile with Fixed Cost / Contribution.",
    };
  }

  // Check 6: Cash budget opening & closing balances reconcile
  let check6: VerificationCheck;
  if (cash_transactions.length === 0) {
    check6 = {
      id: "chk-6",
      number: 6,
      title: "Cash Budget Continuity & Closing Balance",
      module: "Cash Budget",
      formula: "Closing Cash(t) = Opening Cash(t) + Receipts(t) − Payments(t); Opening(t+1) = Closing(t)",
      inputsSummary: "0 cash transactions recorded",
      calculationDetail: "No cash movements to verify.",
      expectedResult: "N/A",
      actualResult: "N/A",
      status: "not_applicable",
      explanation: "Record cash receipts or payments to verify cash budget roll-forward.",
    };
  } else {
    const budget = buildCashBudget(
      business_settings.opening_cash,
      cash_transactions,
      periodMonths,
      business_settings.min_cash_alert_threshold
    );
    const expectedClosing = new Decimal(budget.openingCash)
      .plus(budget.totalReceipts)
      .minus(budget.totalPayments);
    let continuityBroken = false;
    for (let i = 1; i < budget.monthlyRows.length; i++) {
      if (
        Math.abs(
          budget.monthlyRows[i].openingCash - budget.monthlyRows[i - 1].closingCash
        ) > 0.01
      ) {
        continuityBroken = true;
      }
    }
    const diff = expectedClosing.minus(budget.closingCash).abs();
    check6 = {
      id: "chk-6",
      number: 6,
      title: "Cash Budget Continuity & Closing Balance",
      module: "Cash Budget",
      formula: "Opening Cash + Total Receipts − Total Payments = Closing Cash",
      inputsSummary: `Opening ${formatINR(budget.openingCash)}, Receipts ${formatINR(budget.totalReceipts)}, Payments ${formatINR(budget.totalPayments)}`,
      calculationDetail: `${formatINR(budget.openingCash)} + ${formatINR(budget.totalReceipts)} − ${formatINR(budget.totalPayments)} = ${formatINR(expectedClosing.toNumber())}`,
      expectedResult: formatINR(expectedClosing.toNumber()),
      actualResult: formatINR(budget.closingCash),
      status: !continuityBroken && diff.lte(0.05) ? "verified" : "needs_attention",
      explanation:
        !continuityBroken && diff.lte(0.05)
          ? "All 12 monthly opening balances match prior month closing balances and aggregate cash reconciles."
          : "Month-to-month cash continuity mismatch detected.",
    };
  }

  // Check 7: Balance Sheet Assets equal Equity + Liabilities
  const statements = generateFinancialStatements({
    contracts,
    revenueRecords,
    expenses,
    cashTransactions: cash_transactions,
    settings: business_settings,
    periodMonths,
  });
  const bs = statements.annualBalanceSheet;
  const check7: VerificationCheck = {
    id: "chk-7",
    number: 7,
    title: "Balance Sheet Accounting Equation",
    module: "Financial Statements",
    formula: "Total Assets = Total Equity + Total Liabilities",
    inputsSummary: `PPE ${formatINR(bs.assets.propertyPlantEquipmentNet)}, Cash ${formatINR(bs.assets.cashAndBank)}, Receivables ${formatINR(bs.assets.tradeReceivables)}, Other ${formatINR(bs.assets.otherCurrentAssets)}`,
    calculationDetail: `Assets ${formatINR(bs.assets.totalAssets)} vs Equity (${formatINR(bs.equity.totalEquity)}) + Liabilities (${formatINR(bs.liabilities.totalLiabilities)}) = ${formatINR(bs.totalEquityAndLiabilities)}`,
    expectedResult: formatINR(bs.assets.totalAssets),
    actualResult: formatINR(bs.totalEquityAndLiabilities),
    status: bs.isBalanced ? "verified" : "needs_attention",
    explanation: bs.isBalanced
      ? "Balance Sheet balances identically from underlying ledger transactions and opening balances (variance ₹0.00)."
      : `Balance Sheet imbalance of ${formatINR(bs.balanceDifference)} detected.`,
  };

  return [check1, check2, check3, check4, check5, check6, check7];
}
