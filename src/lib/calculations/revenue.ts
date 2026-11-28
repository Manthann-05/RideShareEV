import Decimal from "decimal.js";
import type { CashTransaction, Contract, RefundPolicy, RevenueRecord } from "@/types/accounting";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

export interface AllocationResult {
  transactionPrice: number;
  bikeSsp: number;
  subscriptionSsp: number;
  totalSsp: number;
  bikeRatioPct: number;
  subscriptionRatioPct: number;
  bikeAllocation: number;
  subscriptionAllocation: number;
  totalAllocated: number;
  allocationVariance: number;
  isReconciled: boolean;
}

export interface MonthlyScheduleRow {
  contractId: string;
  contractCode: string;
  periodMonth: string; // YYYY-MM
  openingContractLiability: number;
  cashReceived: number;
  bikeRevenue: number;
  subscriptionRevenue: number;
  adjustments: number; // Cancellation settlement / forfeited revenue
  refundsPaid: number;
  closingContractLiability: number;
  closingContractAsset: number; // Receivable if recognised > cash collected
  totalRecognisedRevenue: number;
}

export interface CancellationSettlement {
  monthsRecognised: number;
  monthsRemaining: number;
  bikeRecognised: number;
  subscriptionRecognised: number;
  totalRecognisedBeforeCancel: number;
  unrecognisedConsideration: number;
  cashCollected: number;
  unearnedCashBalance: number;
  refundAmount: number;
  forfeitedSettlementRevenue: number;
}

function r2(val: Decimal): number {
  return val.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function addMonthsToPeriod(startDate: string, offsetMonths: number): string {
  const [y, m] = startDate.slice(0, 7).split("-").map(Number);
  const date = new Date(y, m - 1 + offsetMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function allocateTransactionPrice(
  transactionPrice: number,
  bikeSsp: number,
  subscriptionSsp: number
): AllocationResult {
  if (!Number.isFinite(transactionPrice) || transactionPrice <= 0) {
    throw new Error("Transaction price must be greater than zero.");
  }
  if (!Number.isFinite(bikeSsp) || bikeSsp < 0 || !Number.isFinite(subscriptionSsp) || subscriptionSsp < 0) {
    throw new Error("Standalone selling prices cannot be negative.");
  }

  const tp = new Decimal(transactionPrice);
  const bSsp = new Decimal(bikeSsp);
  const sSsp = new Decimal(subscriptionSsp);
  const totalSsp = bSsp.plus(sSsp);

  if (totalSsp.lte(0)) {
    throw new Error("Total standalone selling price must be greater than zero.");
  }

  const bikeRatio = bSsp.div(totalSsp);
  const subRatio = sSsp.div(totalSsp);

  const bikeAllocationDec = tp.times(bikeRatio).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  // Remainder assigned to subscription PO so total allocated equals transaction price exactly
  const subscriptionAllocationDec = tp.minus(bikeAllocationDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const totalAllocatedDec = bikeAllocationDec.plus(subscriptionAllocationDec);
  const varianceDec = tp.minus(totalAllocatedDec);

  return {
    transactionPrice: r2(tp),
    bikeSsp: r2(bSsp),
    subscriptionSsp: r2(sSsp),
    totalSsp: r2(totalSsp),
    bikeRatioPct: bikeRatio.times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    subscriptionRatioPct: subRatio.times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    bikeAllocation: bikeAllocationDec.toNumber(),
    subscriptionAllocation: subscriptionAllocationDec.toNumber(),
    totalAllocated: totalAllocatedDec.toNumber(),
    allocationVariance: varianceDec.toNumber(),
    isReconciled: varianceDec.abs().lte(0.01),
  };
}

export function calculateCancellationSettlement(
  contract: Pick<
    Contract,
    | "start_date"
    | "duration_months"
    | "transaction_price"
    | "bike_ssp"
    | "subscription_ssp"
    | "amount_received"
    | "delivery_date"
    | "refund_policy"
    | "refund_amount"
  >,
  cancelledAt: string,
  overridePolicy?: RefundPolicy,
  customRefund?: number
): CancellationSettlement {
  const alloc = allocateTransactionPrice(
    contract.transaction_price,
    contract.bike_ssp,
    contract.subscription_ssp
  );
  const policy = overridePolicy ?? contract.refund_policy;
  const startMonth = contract.start_date.slice(0, 7);
  const cancelMonth = cancelledAt.slice(0, 7);

  let monthsElapsed = 0;
  for (let i = 0; i < contract.duration_months; i++) {
    const pm = addMonthsToPeriod(startMonth, i);
    if (pm < cancelMonth) {
      monthsElapsed++;
    }
  }
  monthsElapsed = Math.max(0, Math.min(contract.duration_months, monthsElapsed));
  const monthsRemaining = contract.duration_months - monthsElapsed;

  const bikeRecognisedDec = contract.delivery_date
    ? new Decimal(alloc.bikeAllocation)
    : new Decimal(0);

  const subAllocDec = new Decimal(alloc.subscriptionAllocation);
  const monthlySub = subAllocDec
    .div(contract.duration_months)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  let subRecognisedDec = new Decimal(0);
  if (monthsElapsed === contract.duration_months) {
    subRecognisedDec = subAllocDec;
  } else if (monthsElapsed > 0) {
    subRecognisedDec = monthlySub.times(monthsElapsed).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }

  const totalRecognisedDec = bikeRecognisedDec.plus(subRecognisedDec);
  const unrecognisedDec = new Decimal(alloc.transactionPrice)
    .minus(totalRecognisedDec)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const cashCollectedDec = new Decimal(contract.amount_received);
  const unearnedCashDec = Decimal.max(0, cashCollectedDec.minus(totalRecognisedDec));

  let refundDec = new Decimal(0);
  if (typeof customRefund === "number" && Number.isFinite(customRefund) && customRefund >= 0) {
    refundDec = Decimal.min(unearnedCashDec, new Decimal(customRefund)).toDecimalPlaces(
      2,
      Decimal.ROUND_HALF_UP
    );
  } else if (policy === "pro_rata_refund") {
    refundDec = unearnedCashDec.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } else if (policy === "partial_refund_fee") {
    // 50% refund of unearned cash; remaining 50% retained as cancellation fee revenue
    refundDec = unearnedCashDec.times(0.5).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } else {
    refundDec = new Decimal(0);
  }

  const forfeitedDec = Decimal.max(0, unearnedCashDec.minus(refundDec)).toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP
  );

  return {
    monthsRecognised: monthsElapsed,
    monthsRemaining,
    bikeRecognised: r2(bikeRecognisedDec),
    subscriptionRecognised: r2(subRecognisedDec),
    totalRecognisedBeforeCancel: r2(totalRecognisedDec),
    unrecognisedConsideration: r2(unrecognisedDec),
    cashCollected: r2(cashCollectedDec),
    unearnedCashBalance: r2(unearnedCashDec),
    refundAmount: r2(refundDec),
    forfeitedSettlementRevenue: r2(forfeitedDec),
  };
}

export function generateContractRevenueSchedule(
  contract: Contract,
  cashTransactions: CashTransaction[] = []
): MonthlyScheduleRow[] {
  if (contract.status === "draft") {
    return [];
  }

  const alloc = allocateTransactionPrice(
    contract.transaction_price,
    contract.bike_ssp,
    contract.subscription_ssp
  );

  const contractMonths: string[] = [];
  for (let i = 0; i < contract.duration_months; i++) {
    contractMonths.push(addMonthsToPeriod(contract.start_date, i));
  }

  const deliveryMonth = contract.delivery_date ? contract.delivery_date.slice(0, 7) : null;
  const cancelMonth =
    contract.status === "cancelled" && contract.cancelled_at
      ? contract.cancelled_at.slice(0, 7)
      : null;

  // Map cash receipts and refunds for this contract by YYYY-MM
  const cashByMonth = new Map<string, Decimal>();
  const refundsByMonth = new Map<string, Decimal>();

  const linkedTxs = cashTransactions.filter((t) => t.contract_id === contract.id);
  if (linkedTxs.length > 0) {
    for (const tx of linkedTxs) {
      const m = tx.transaction_date.slice(0, 7);
      if (tx.transaction_type === "receipt") {
        cashByMonth.set(m, (cashByMonth.get(m) ?? new Decimal(0)).plus(tx.amount));
      } else if (tx.transaction_type === "payment" && tx.category === "refund") {
        refundsByMonth.set(m, (refundsByMonth.get(m) ?? new Decimal(0)).plus(tx.amount));
      }
    }
  } else if (contract.amount_received > 0) {
    // Fallback if no explicit cash_transaction rows exist for a newly created contract
    const firstMonth = contractMonths[0];
    cashByMonth.set(firstMonth, new Decimal(contract.amount_received));
    if (contract.status === "cancelled" && contract.refund_amount > 0 && cancelMonth) {
      refundsByMonth.set(cancelMonth, new Decimal(contract.refund_amount));
    }
  }

  // Ensure delivery/cancel/cash months are included if outside nominal window
  const allMonthsSet = new Set<string>(contractMonths);
  if (deliveryMonth) allMonthsSet.add(deliveryMonth);
  if (cancelMonth) allMonthsSet.add(cancelMonth);
  for (const m of cashByMonth.keys()) allMonthsSet.add(m);
  for (const m of refundsByMonth.keys()) allMonthsSet.add(m);

  const sortedMonths = Array.from(allMonthsSet).sort();

  const subAllocDec = new Decimal(alloc.subscriptionAllocation);
  const baseMonthlySub = subAllocDec
    .div(contract.duration_months)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  let cumulativeSubRecognised = new Decimal(0);
  let bikeRecognisedAlready = false;
  let runningNetPosition = new Decimal(0); // +ve = Contract Liability, -ve = Contract Asset

  const settlement =
    contract.status === "cancelled" && contract.cancelled_at
      ? calculateCancellationSettlement(
          contract,
          contract.cancelled_at,
          contract.refund_policy,
          contract.refund_amount
        )
      : null;

  const rows: MonthlyScheduleRow[] = [];

  for (const periodMonth of sortedMonths) {
    const isContractMonth = contractMonths.includes(periodMonth);
    const isAfterCancel = cancelMonth ? periodMonth >= cancelMonth : false;

    const openingNet = runningNetPosition;
    const cashReceivedDec = cashByMonth.get(periodMonth) ?? new Decimal(0);
    const refundPaidDec = refundsByMonth.get(periodMonth) ?? new Decimal(0);

    let bikeRevDec = new Decimal(0);
    if (!bikeRecognisedAlready && deliveryMonth && periodMonth === deliveryMonth) {
      bikeRevDec = new Decimal(alloc.bikeAllocation);
      bikeRecognisedAlready = true;
    }

    let subRevDec = new Decimal(0);
    if (isContractMonth && !isAfterCancel) {
      const monthIdx = contractMonths.indexOf(periodMonth);
      const isFinalContractMonth = monthIdx === contract.duration_months - 1;
      if (isFinalContractMonth && !cancelMonth) {
        subRevDec = subAllocDec.minus(cumulativeSubRecognised).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      } else {
        subRevDec = baseMonthlySub;
      }
      cumulativeSubRecognised = cumulativeSubRecognised.plus(subRevDec);
    }

    let adjustmentDec = new Decimal(0);
    if (settlement && cancelMonth && periodMonth === cancelMonth) {
      adjustmentDec = new Decimal(settlement.forfeitedSettlementRevenue);
    }

    const totalRecognisedDec = bikeRevDec.plus(subRevDec).plus(adjustmentDec);

    const closingNet = openingNet
      .plus(cashReceivedDec)
      .minus(refundPaidDec)
      .minus(totalRecognisedDec)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    runningNetPosition = closingNet;

    rows.push({
      contractId: contract.id,
      contractCode: contract.contract_code,
      periodMonth,
      openingContractLiability: r2(Decimal.max(0, openingNet)),
      cashReceived: r2(cashReceivedDec),
      bikeRevenue: r2(bikeRevDec),
      subscriptionRevenue: r2(subRevDec),
      adjustments: r2(adjustmentDec),
      refundsPaid: r2(refundPaidDec),
      closingContractLiability: r2(Decimal.max(0, closingNet)),
      closingContractAsset: r2(Decimal.max(0, closingNet.neg())),
      totalRecognisedRevenue: r2(totalRecognisedDec),
    });
  }

  return rows;
}

export function buildRevenueRecordsForContracts(
  contracts: Contract[],
  cashTransactions: CashTransaction[]
): RevenueRecord[] {
  const records: RevenueRecord[] = [];
  for (const contract of contracts) {
    const schedule = generateContractRevenueSchedule(contract, cashTransactions);
    for (const row of schedule) {
      records.push({
        id: `rev-${contract.id}-${row.periodMonth}`,
        contract_id: contract.id,
        period_month: row.periodMonth,
        opening_contract_liability: row.openingContractLiability,
        bike_revenue: row.bikeRevenue,
        subscription_revenue: row.subscriptionRevenue,
        adjustments: row.adjustments,
        closing_contract_liability: row.closingContractLiability,
        created_at: contract.created_at,
      });
    }
  }
  return records;
}
