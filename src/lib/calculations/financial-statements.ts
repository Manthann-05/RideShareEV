import Decimal from "decimal.js";
import type {
  BusinessSettings,
  CashTransaction,
  Contract,
  Expense,
  RevenueRecord,
} from "@/types/accounting";
import { buildRevenueRecordsForContracts, generateContractRevenueSchedule } from "./revenue";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

export interface ProfitAndLossStatement {
  periodLabel: string;
  eBikeRevenue: number;
  subscriptionRevenue: number;
  settlementAdjustments: number;
  totalRevenue: number;
  variableCosts: number;
  contribution: number;
  fixedOperatingExpenses: number;
  depreciation: number;
  financeCosts: number;
  profitBeforeTax: number;
  taxExpense: number;
  netProfit: number;
}

export interface BalanceSheetStatement {
  asOfLabel: string;
  assets: {
    propertyPlantEquipmentGross: number;
    accumulatedDepreciation: number;
    propertyPlantEquipmentNet: number;
    cashAndBank: number;
    tradeReceivables: number;
    otherCurrentAssets: number;
    totalAssets: number;
  };
  equity: {
    shareCapital: number;
    retainedEarnings: number;
    totalEquity: number;
  };
  liabilities: {
    contractLiabilities: number;
    tradePayables: number;
    loans: number;
    otherLiabilities: number;
    totalLiabilities: number;
  };
  totalEquityAndLiabilities: number;
  balanceDifference: number;
  isBalanced: boolean;
}

export interface FinancialStatementsBundle {
  annualPnL: ProfitAndLossStatement;
  annualBalanceSheet: BalanceSheetStatement;
  monthlyStatements: Array<{
    periodMonth: string;
    pnl: ProfitAndLossStatement;
    balanceSheet: BalanceSheetStatement;
  }>;
  assumptions: string[];
  reconciliationBreakdown: Array<{
    item: string;
    formula: string;
    amount: number;
  }>;
}

function r2(d: Decimal): number {
  return d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function generateFinancialStatements(params: {
  contracts: Contract[];
  revenueRecords?: RevenueRecord[];
  expenses: Expense[];
  cashTransactions: CashTransaction[];
  settings: BusinessSettings;
  periodMonths: string[];
}): FinancialStatementsBundle {
  const { contracts, expenses, cashTransactions, settings, periodMonths } = params;
  const allRevenueRecords =
    params.revenueRecords && params.revenueRecords.length > 0
      ? params.revenueRecords
      : buildRevenueRecordsForContracts(contracts, cashTransactions);

  const firstMonth = periodMonths[0];
  const lastMonth = periodMonths[periodMonths.length - 1];

  // Validate opening balance equality: Opening Assets = Opening Equity + Opening Liabilities
  const openingTotalAssets = new Decimal(settings.opening_ppe)
    .plus(settings.opening_cash)
    .plus(settings.opening_other_current_assets);
  const openingTotalEqLiab = new Decimal(settings.opening_share_capital)
    .plus(settings.opening_retained_earnings)
    .plus(settings.opening_loans);
  const openingImbalance = openingTotalAssets.minus(openingTotalEqLiab);

  // Build per-contract schedules so we know exact cumulative Contract Liability vs Contract Asset (Receivables) at any month
  const contractSchedules = contracts.map((c) => ({
    contract: c,
    rows: generateContractRevenueSchedule(c, cashTransactions),
  }));

  let cumEBikeRev = new Decimal(0);
  let cumSubRev = new Decimal(0);
  let cumAdjustments = new Decimal(0);
  let cumVarCosts = new Decimal(0);
  let cumFixedCosts = new Decimal(0);
  let cumDepreciation = new Decimal(0);
  let cumFinanceCosts = new Decimal(0);
  let cumTaxExpense = new Decimal(0);

  let cumCashReceipts = new Decimal(0);
  let cumCashPayments = new Decimal(0);
  let cumEquipmentPurchases = new Decimal(0);
  let cumLoanRepayments = new Decimal(0);
  let cumOperatingCashPaid = new Decimal(0);

  // Also include pre-FY transactions if any existed before firstMonth?
  // For FY isolation, we evaluate transactions within periodMonths from FY opening balances.
  const monthlyStatements: Array<{
    periodMonth: string;
    pnl: ProfitAndLossStatement;
    balanceSheet: BalanceSheetStatement;
  }> = [];

  for (const month of periodMonths) {
    const monthRevRows = allRevenueRecords.filter((r) => r.period_month === month);
    const mBikeRev = monthRevRows.reduce((a, r) => a.plus(r.bike_revenue), new Decimal(0));
    const mSubRev = monthRevRows.reduce((a, r) => a.plus(r.subscription_revenue), new Decimal(0));
    const mAdj = monthRevRows.reduce((a, r) => a.plus(r.adjustments), new Decimal(0));
    const mTotalRev = mBikeRev.plus(mSubRev).plus(mAdj);

    const monthExpenses = expenses.filter((e) => e.expense_date.slice(0, 7) === month);
    const mVar = monthExpenses
      .filter((e) => e.cost_type === "variable")
      .reduce((a, e) => a.plus(e.amount), new Decimal(0));
    const mFixed = monthExpenses
      .filter((e) => e.cost_type === "fixed")
      .reduce((a, e) => a.plus(e.amount), new Decimal(0));

    const monthTxs = cashTransactions.filter((t) => t.transaction_date.slice(0, 7) === month);
    const mReceipts = monthTxs
      .filter((t) => t.transaction_type === "receipt")
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));
    const mPayments = monthTxs
      .filter((t) => t.transaction_type === "payment")
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));
    const mEquip = monthTxs
      .filter((t) => t.transaction_type === "payment" && t.category === "equipment_purchase")
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));
    const mLoanRepay = monthTxs
      .filter((t) => t.transaction_type === "payment" && t.category === "loan_repayment")
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));
    const mOpCashPaid = monthTxs
      .filter(
        (t) =>
          t.transaction_type === "payment" &&
          t.category !== "equipment_purchase" &&
          t.category !== "loan_repayment" &&
          t.category !== "refund"
      )
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));

    cumEquipmentPurchases = cumEquipmentPurchases.plus(mEquip);
    cumLoanRepayments = cumLoanRepayments.plus(mLoanRepay);
    cumOperatingCashPaid = cumOperatingCashPaid.plus(mOpCashPaid);
    cumCashReceipts = cumCashReceipts.plus(mReceipts);
    cumCashPayments = cumCashPayments.plus(mPayments);

    // Monthly depreciation on Gross PPE (Opening PPE + cumulative equipment purchases)
    const grossPpe = new Decimal(settings.opening_ppe).plus(cumEquipmentPurchases);
    const mDepreciation = grossPpe
      .times(settings.depreciation_rate_pct)
      .div(100)
      .div(12)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    // Monthly interest on current loan balance (Opening loans - cumulative repayments)
    const currentLoans = Decimal.max(0, new Decimal(settings.opening_loans).minus(cumLoanRepayments));
    const mFinance = currentLoans
      .times(settings.interest_rate_pct)
      .div(100)
      .div(12)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const mContribution = mTotalRev.minus(mVar);
    const mPbt = mContribution.minus(mFixed).minus(mDepreciation).minus(mFinance);
    const mTax = mPbt.gt(0)
      ? mPbt.times(settings.tax_rate_pct).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(0);
    const mNetProfit = mPbt.minus(mTax);

    cumEBikeRev = cumEBikeRev.plus(mBikeRev);
    cumSubRev = cumSubRev.plus(mSubRev);
    cumAdjustments = cumAdjustments.plus(mAdj);
    cumVarCosts = cumVarCosts.plus(mVar);
    cumFixedCosts = cumFixedCosts.plus(mFixed);
    cumDepreciation = cumDepreciation.plus(mDepreciation);
    cumFinanceCosts = cumFinanceCosts.plus(mFinance);
    cumTaxExpense = cumTaxExpense.plus(mTax);

    const cumTotalRev = cumEBikeRev.plus(cumSubRev).plus(cumAdjustments);
    const cumNetProfit = cumTotalRev
      .minus(cumVarCosts)
      .minus(cumFixedCosts)
      .minus(cumDepreciation)
      .minus(cumFinanceCosts)
      .minus(cumTaxExpense);

    // Contract Liability & Trade Receivables as of end of `month`
    // Calculated per contract from cumulative recognised revenue vs cumulative net customer cash within FY
    let totalContractLiability = new Decimal(0);
    let totalContractAssetReceivable = new Decimal(0);

    for (const { contract, rows } of contractSchedules) {
      if (contract.status === "draft") continue;
      const rowsUpToMonth = rows.filter(
        (r) => r.periodMonth >= firstMonth && r.periodMonth <= month
      );
      if (rowsUpToMonth.length === 0) continue;

      const cCash = rowsUpToMonth.reduce((a, r) => a.plus(r.cashReceived), new Decimal(0));
      const cRefund = rowsUpToMonth.reduce((a, r) => a.plus(r.refundsPaid), new Decimal(0));
      const cRev = rowsUpToMonth.reduce(
        (a, r) => a.plus(r.bikeRevenue).plus(r.subscriptionRevenue).plus(r.adjustments),
        new Decimal(0)
      );
      const netContractPos = cCash.minus(cRefund).minus(cRev);
      if (netContractPos.gt(0)) {
        totalContractLiability = totalContractLiability.plus(netContractPos);
      } else if (netContractPos.lt(0)) {
        totalContractAssetReceivable = totalContractAssetReceivable.plus(netContractPos.neg());
      }
    }

    // Any unlinked customer receipts/refunds (if manual cash transactions exist without contract_id)
    const unlinkedCustomerReceipts = cashTransactions
      .filter(
        (t) =>
          !t.contract_id &&
          t.transaction_date.slice(0, 7) >= firstMonth &&
          t.transaction_date.slice(0, 7) <= month &&
          t.transaction_type === "receipt" &&
          (t.category === "customer_advance" || t.category === "subscription_collection")
      )
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));

    const unlinkedOtherReceipts = cashTransactions
      .filter(
        (t) =>
          !t.contract_id &&
          t.transaction_date.slice(0, 7) >= firstMonth &&
          t.transaction_date.slice(0, 7) <= month &&
          t.transaction_type === "receipt" &&
          t.category === "other_receipt"
      )
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));

    const unlinkedRefunds = cashTransactions
      .filter(
        (t) =>
          !t.contract_id &&
          t.transaction_date.slice(0, 7) >= firstMonth &&
          t.transaction_date.slice(0, 7) <= month &&
          t.transaction_type === "payment" &&
          t.category === "refund"
      )
      .reduce((a, t) => a.plus(t.amount), new Decimal(0));

    // Also handle any contract cash that was collected outside `periodMonths`? Wait:
    // Cash balance tracks `cashTransactions` in `periodMonths`. So contract cash inside `periodMonths` matches Cash & Bank identically!
    const netUnlinkedCustomerPos = unlinkedCustomerReceipts
      .plus(unlinkedOtherReceipts)
      .minus(unlinkedRefunds);
    if (netUnlinkedCustomerPos.gt(0)) {
      totalContractLiability = totalContractLiability.plus(netUnlinkedCustomerPos);
    }

    // Accrual reconciliation for Operating Expenses vs Operating Cash Paid
    const totalIncurredOps = cumVarCosts.plus(cumFixedCosts);
    const expenseTimingDiff = totalIncurredOps.minus(cumOperatingCashPaid);
    const accruedTradePayables = Decimal.max(0, expenseTimingDiff);
    const prepaidExpensesAsset = Decimal.max(0, expenseTimingDiff.neg());

    const cashAndBank = new Decimal(settings.opening_cash)
      .plus(cumCashReceipts)
      .minus(cumCashPayments);
    const netPpe = grossPpe.minus(cumDepreciation);
    const otherCurrentAssets = new Decimal(settings.opening_other_current_assets).plus(
      prepaidExpensesAsset
    );

    const totalAssets = netPpe
      .plus(cashAndBank)
      .plus(totalContractAssetReceivable)
      .plus(otherCurrentAssets)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const shareCapital = new Decimal(settings.opening_share_capital);
    const retainedEarnings = new Decimal(settings.opening_retained_earnings)
      .plus(cumNetProfit)
      .plus(openingImbalance); // Only non-zero if user customized unbalanced opening settings; disclosed in assumptions
    const totalEquity = shareCapital.plus(retainedEarnings);

    // Other liabilities = accrued tax provision + accrued finance costs
    const otherLiabilities = cumTaxExpense.plus(cumFinanceCosts);
    const totalLiabilities = totalContractLiability
      .plus(accruedTradePayables)
      .plus(currentLoans)
      .plus(otherLiabilities);

    const totalEqAndLiab = totalEquity
      .plus(totalLiabilities)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const diff = totalAssets.minus(totalEqAndLiab).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    monthlyStatements.push({
      periodMonth: month,
      pnl: {
        periodLabel: month,
        eBikeRevenue: r2(mBikeRev),
        subscriptionRevenue: r2(mSubRev),
        settlementAdjustments: r2(mAdj),
        totalRevenue: r2(mTotalRev),
        variableCosts: r2(mVar),
        contribution: r2(mContribution),
        fixedOperatingExpenses: r2(mFixed),
        depreciation: r2(mDepreciation),
        financeCosts: r2(mFinance),
        profitBeforeTax: r2(mPbt),
        taxExpense: r2(mTax),
        netProfit: r2(mNetProfit),
      },
      balanceSheet: {
        asOfLabel: month,
        assets: {
          propertyPlantEquipmentGross: r2(grossPpe),
          accumulatedDepreciation: r2(cumDepreciation),
          propertyPlantEquipmentNet: r2(netPpe),
          cashAndBank: r2(cashAndBank),
          tradeReceivables: r2(totalContractAssetReceivable),
          otherCurrentAssets: r2(otherCurrentAssets),
          totalAssets: r2(totalAssets),
        },
        equity: {
          shareCapital: r2(shareCapital),
          retainedEarnings: r2(retainedEarnings),
          totalEquity: r2(totalEquity),
        },
        liabilities: {
          contractLiabilities: r2(totalContractLiability),
          tradePayables: r2(accruedTradePayables),
          loans: r2(currentLoans),
          otherLiabilities: r2(otherLiabilities),
          totalLiabilities: r2(totalLiabilities),
        },
        totalEquityAndLiabilities: r2(totalEqAndLiab),
        balanceDifference: r2(diff),
        isBalanced: diff.abs().lte(0.05),
      },
    });
  }

  const annualTotalRev = cumEBikeRev.plus(cumSubRev).plus(cumAdjustments);
  const annualContribution = annualTotalRev.minus(cumVarCosts);
  const annualPbt = annualContribution
    .minus(cumFixedCosts)
    .minus(cumDepreciation)
    .minus(cumFinanceCosts);
  const annualNetProfit = annualPbt.minus(cumTaxExpense);

  const finalBs = monthlyStatements[monthlyStatements.length - 1]?.balanceSheet ?? {
    asOfLabel: lastMonth,
    assets: {
      propertyPlantEquipmentGross: settings.opening_ppe,
      accumulatedDepreciation: 0,
      propertyPlantEquipmentNet: settings.opening_ppe,
      cashAndBank: settings.opening_cash,
      tradeReceivables: 0,
      otherCurrentAssets: settings.opening_other_current_assets,
      totalAssets: r2(openingTotalAssets),
    },
    equity: {
      shareCapital: settings.opening_share_capital,
      retainedEarnings: settings.opening_retained_earnings,
      totalEquity: r2(new Decimal(settings.opening_share_capital).plus(settings.opening_retained_earnings)),
    },
    liabilities: {
      contractLiabilities: 0,
      tradePayables: 0,
      loans: settings.opening_loans,
      otherLiabilities: 0,
      totalLiabilities: settings.opening_loans,
    },
    totalEquityAndLiabilities: r2(openingTotalEqLiab),
    balanceDifference: r2(openingImbalance),
    isBalanced: openingImbalance.abs().lte(0.05),
  };

  const assumptions = [
    `Depreciation is computed monthly on Gross PPE (Opening PPE + Equipment Purchases) at ${settings.depreciation_rate_pct}% p.a. Straight-Line Method.`,
    `Finance costs are accrued monthly on outstanding loan balance at ${settings.interest_rate_pct}% p.a.`,
    `Corporate tax expense is provisioned at ${settings.tax_rate_pct}% of positive monthly Profit Before Tax (PBT) and carried under Other Liabilities until paid.`,
    `Ind AS 115 Contract Liabilities and Trade Receivables (Contract Assets) are derived strictly from cumulative customer cash collections less cumulative recognised revenue.`,
    `Differences between incurred operating expenses (P&L) and operating cash outflows (Cash Budget) are automatically tracked as Accrued Trade Payables or Prepaid Expenses.`,
  ];
  if (openingImbalance.abs().gt(0.01)) {
    assumptions.push(
      `Note: Opening Balance Sheet settings had an initial variance of ₹${openingImbalance.toFixed(2)}, reflected in opening retained earnings.`
    );
  }

  const reconciliationBreakdown = [
    {
      item: "Closing Cash & Bank",
      formula: "Opening Cash + Total Receipts − Total Payments",
      amount: finalBs.assets.cashAndBank,
    },
    {
      item: "Net PPE",
      formula: "Opening PPE + Equipment Purchases − Accumulated Depreciation",
      amount: finalBs.assets.propertyPlantEquipmentNet,
    },
    {
      item: "Contract Liability (Deferred Revenue)",
      formula: "Σ max(0, Cash Collected − Refunds − Recognised Revenue) per contract",
      amount: finalBs.liabilities.contractLiabilities,
    },
    {
      item: "Trade Receivables (Contract Asset)",
      formula: "Σ max(0, Recognised Revenue − (Cash Collected − Refunds)) per contract",
      amount: finalBs.assets.tradeReceivables,
    },
    {
      item: "Retained Earnings",
      formula: "Opening Retained Earnings + Cumulative Net Profit",
      amount: finalBs.equity.retainedEarnings,
    },
    {
      item: "Balance Sheet Check (Assets − [Equity + Liabilities])",
      formula: "Total Assets − Total Equity & Liabilities (must equal ₹0.00)",
      amount: finalBs.balanceDifference,
    },
  ];

  return {
    annualPnL: {
      periodLabel: settings.financial_year,
      eBikeRevenue: r2(cumEBikeRev),
      subscriptionRevenue: r2(cumSubRev),
      settlementAdjustments: r2(cumAdjustments),
      totalRevenue: r2(annualTotalRev),
      variableCosts: r2(cumVarCosts),
      contribution: r2(annualContribution),
      fixedOperatingExpenses: r2(cumFixedCosts),
      depreciation: r2(cumDepreciation),
      financeCosts: r2(cumFinanceCosts),
      profitBeforeTax: r2(annualPbt),
      taxExpense: r2(cumTaxExpense),
      netProfit: r2(annualNetProfit),
    },
    annualBalanceSheet: finalBs,
    monthlyStatements,
    assumptions,
    reconciliationBreakdown,
  };
}
