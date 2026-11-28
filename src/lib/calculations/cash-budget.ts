import Decimal from "decimal.js";
import type { CashCategory, CashTransaction } from "@/types/accounting";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

export interface MonthlyCashBudgetRow {
  periodMonth: string;
  openingCash: number;
  receipts: {
    customerAdvance: number;
    subscriptionCollection: number;
    otherReceipt: number;
    totalReceipts: number;
  };
  payments: {
    operatingExpense: number;
    salaries: number;
    maintenance: number;
    marketing: number;
    equipmentPurchase: number;
    refund: number;
    loanRepayment: number;
    otherPayment: number;
    totalPayments: number;
  };
  netCashFlow: number;
  closingCash: number;
  isShortageAlert: boolean;
  isNegativeCash: boolean;
}

export interface AnnualCashBudgetSummary {
  openingCash: number;
  totalReceipts: number;
  totalPayments: number;
  netCashFlow: number;
  closingCash: number;
  minimumClosingCash: number;
  shortageMonths: string[];
  monthlyRows: MonthlyCashBudgetRow[];
}

function r2(d: Decimal): number {
  return d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function calculateSimpleCashBalance(
  openingCash: number,
  receipts: number,
  payments: number
): number {
  if (openingCash < 0 || receipts < 0 || payments < 0) {
    // Allow negative opening cash in distress scenarios, but reject negative receipt/payment entries
    if (receipts < 0 || payments < 0) {
      throw new Error("Receipts and payments must be non-negative.");
    }
  }
  return r2(new Decimal(openingCash).plus(receipts).minus(payments));
}

export function buildCashBudget(
  initialOpeningCash: number,
  transactions: CashTransaction[],
  periodMonths: string[],
  minCashAlertThreshold = 100000
): AnnualCashBudgetSummary {
  const byMonth = new Map<string, CashTransaction[]>();
  for (const m of periodMonths) {
    byMonth.set(m, []);
  }
  for (const tx of transactions) {
    const m = tx.transaction_date.slice(0, 7);
    if (byMonth.has(m)) {
      byMonth.get(m)!.push(tx);
    }
  }

  let runningOpening = new Decimal(initialOpeningCash);
  let totalReceiptsAll = new Decimal(0);
  let totalPaymentsAll = new Decimal(0);
  let minClosing = new Decimal(initialOpeningCash);
  const shortageMonths: string[] = [];
  const monthlyRows: MonthlyCashBudgetRow[] = [];

  for (const month of periodMonths) {
    const txs = byMonth.get(month) ?? [];

    const sumCat = (type: "receipt" | "payment", cat: CashCategory): Decimal =>
      txs
        .filter((t) => t.transaction_type === type && t.category === cat)
        .reduce((acc, t) => acc.plus(t.amount), new Decimal(0));

    const customerAdvance = sumCat("receipt", "customer_advance");
    const subscriptionCollection = sumCat("receipt", "subscription_collection");
    const otherReceipt = sumCat("receipt", "other_receipt");
    const totalReceipts = customerAdvance.plus(subscriptionCollection).plus(otherReceipt);

    const operatingExpense = sumCat("payment", "operating_expense");
    const salaries = sumCat("payment", "salaries");
    const maintenance = sumCat("payment", "maintenance");
    const marketing = sumCat("payment", "marketing");
    const equipmentPurchase = sumCat("payment", "equipment_purchase");
    const refund = sumCat("payment", "refund");
    const loanRepayment = sumCat("payment", "loan_repayment");
    const otherPayment = sumCat("payment", "other_payment");
    const totalPayments = operatingExpense
      .plus(salaries)
      .plus(maintenance)
      .plus(marketing)
      .plus(equipmentPurchase)
      .plus(refund)
      .plus(loanRepayment)
      .plus(otherPayment);

    const netCashFlow = totalReceipts.minus(totalPayments);
    const closingCash = runningOpening.plus(netCashFlow).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const isNegativeCash = closingCash.lt(0);
    const isShortageAlert = closingCash.lt(minCashAlertThreshold);
    if (isShortageAlert) {
      shortageMonths.push(month);
    }
    if (monthlyRows.length === 0 || closingCash.lt(minClosing)) {
      minClosing = closingCash;
    }

    monthlyRows.push({
      periodMonth: month,
      openingCash: r2(runningOpening),
      receipts: {
        customerAdvance: r2(customerAdvance),
        subscriptionCollection: r2(subscriptionCollection),
        otherReceipt: r2(otherReceipt),
        totalReceipts: r2(totalReceipts),
      },
      payments: {
        operatingExpense: r2(operatingExpense),
        salaries: r2(salaries),
        maintenance: r2(maintenance),
        marketing: r2(marketing),
        equipmentPurchase: r2(equipmentPurchase),
        refund: r2(refund),
        loanRepayment: r2(loanRepayment),
        otherPayment: r2(otherPayment),
        totalPayments: r2(totalPayments),
      },
      netCashFlow: r2(netCashFlow),
      closingCash: r2(closingCash),
      isShortageAlert,
      isNegativeCash,
    });

    totalReceiptsAll = totalReceiptsAll.plus(totalReceipts);
    totalPaymentsAll = totalPaymentsAll.plus(totalPayments);
    runningOpening = closingCash;
  }

  return {
    openingCash: r2(new Decimal(initialOpeningCash)),
    totalReceipts: r2(totalReceiptsAll),
    totalPayments: r2(totalPaymentsAll),
    netCashFlow: r2(totalReceiptsAll.minus(totalPaymentsAll)),
    closingCash: r2(runningOpening),
    minimumClosingCash: r2(minClosing),
    shortageMonths,
    monthlyRows,
  };
}
