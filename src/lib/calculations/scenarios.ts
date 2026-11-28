import Decimal from "decimal.js";
import type {
  BusinessSettings,
  CashTransaction,
  Contract,
  DatabaseSnapshot,
  Expense,
} from "@/types/accounting";
import { buildRevenueRecordsForContracts, calculateCancellationSettlement } from "./revenue";
import { calculateBreakEven } from "./break-even";
import { deriveRecurringDefaults } from "./contribution";
import { buildCashBudget } from "./cash-budget";
import { generateFinancialStatements } from "./financial-statements";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

export type ScenarioPreset = "optimistic" | "base" | "pessimistic" | "custom";

export interface ScenarioInputs {
  preset: ScenarioPreset;
  subscriberGrowthPct: number; // e.g., +30, 0, -20
  subscriptionPriceChangePct: number; // e.g., +10, 0, -10
  maintenanceCostChangePct: number; // e.g., +25
  fixedExpenseChangePct: number; // e.g., +15
  paymentDelayDays: number; // e.g., 0, 30, 60 (delays 1 month of collections)
  simulateMonth7CancellationCount: number; // e.g., 0..5 active contracts cancelled in Month 7
  additionalEquipmentPurchase: number; // e.g., ₹2,50,000 capex in Month 6
}

export interface ScenarioMetricsSnapshot {
  activeSubscribers: number;
  totalRevenue: number;
  deferredRevenueEnding: number;
  recurringContributionPerSub: number;
  bepSubscribers: number | null;
  endingCashBalance: number;
  netProfit: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
}

export interface ScenarioComparisonResult {
  inputs: ScenarioInputs;
  base: ScenarioMetricsSnapshot;
  simulated: ScenarioMetricsSnapshot;
  deltas: {
    activeSubscribers: number;
    totalRevenue: number;
    deferredRevenueEnding: number;
    recurringContributionPerSub: number;
    bepSubscribers: number | null;
    endingCashBalance: number;
    netProfit: number;
  };
  simulatedSnapshot: {
    contracts: Contract[];
    expenses: Expense[];
    cashTransactions: CashTransaction[];
  };
}

export const SCENARIO_PRESETS: Record<Exclude<ScenarioPreset, "custom">, ScenarioInputs> = {
  optimistic: {
    preset: "optimistic",
    subscriberGrowthPct: 30,
    subscriptionPriceChangePct: 10,
    maintenanceCostChangePct: 0,
    fixedExpenseChangePct: 5,
    paymentDelayDays: 0,
    simulateMonth7CancellationCount: 0,
    additionalEquipmentPurchase: 0,
  },
  base: {
    preset: "base",
    subscriberGrowthPct: 0,
    subscriptionPriceChangePct: 0,
    maintenanceCostChangePct: 0,
    fixedExpenseChangePct: 0,
    paymentDelayDays: 0,
    simulateMonth7CancellationCount: 0,
    additionalEquipmentPurchase: 0,
  },
  pessimistic: {
    preset: "pessimistic",
    subscriberGrowthPct: -20,
    subscriptionPriceChangePct: -10,
    maintenanceCostChangePct: 15,
    fixedExpenseChangePct: 10,
    paymentDelayDays: 30,
    simulateMonth7CancellationCount: 2,
    additionalEquipmentPurchase: 0,
  },
};

function computeMetrics(
  contracts: Contract[],
  expenses: Expense[],
  cashTransactions: CashTransaction[],
  settings: BusinessSettings,
  periodMonths: string[]
): ScenarioMetricsSnapshot {
  const revenueRecords = buildRevenueRecordsForContracts(contracts, cashTransactions);
  const statements = generateFinancialStatements({
    contracts,
    revenueRecords,
    expenses,
    cashTransactions,
    settings,
    periodMonths,
  });
  const cashBudget = buildCashBudget(
    settings.opening_cash,
    cashTransactions,
    periodMonths,
    settings.min_cash_alert_threshold
  );
  const contribInput = deriveRecurringDefaults(contracts, revenueRecords, expenses, periodMonths);
  const bep = calculateBreakEven(contribInput);

  return {
    activeSubscribers: contracts.filter((c) => c.status === "active").length,
    totalRevenue: statements.annualPnL.totalRevenue,
    deferredRevenueEnding: statements.annualBalanceSheet.liabilities.contractLiabilities,
    recurringContributionPerSub: bep.contributionPerSubscriber,
    bepSubscribers: bep.breakEvenSubscribers,
    endingCashBalance: cashBudget.closingCash,
    netProfit: statements.annualPnL.netProfit,
    totalAssets: statements.annualBalanceSheet.assets.totalAssets,
    totalLiabilities: statements.annualBalanceSheet.liabilities.totalLiabilities,
    totalEquity: statements.annualBalanceSheet.equity.totalEquity,
  };
}

export function runScenarioSimulation(
  snapshot: DatabaseSnapshot,
  inputs: ScenarioInputs,
  periodMonths: string[]
): ScenarioComparisonResult {
  const baseMetrics = computeMetrics(
    snapshot.contracts,
    snapshot.expenses,
    snapshot.cash_transactions,
    snapshot.business_settings,
    periodMonths
  );

  // Clone arrays non-destructively
  let simContracts: Contract[] = snapshot.contracts.map((c) => ({ ...c }));
  let simExpenses: Expense[] = snapshot.expenses.map((e) => ({ ...e }));
  let simCash: CashTransaction[] = snapshot.cash_transactions.map((t) => ({ ...t }));

  // 1. Apply Subscription Price % change to SSP & transaction price proportionally for active contracts
  if (inputs.subscriptionPriceChangePct !== 0) {
    const subMult = new Decimal(1).plus(new Decimal(inputs.subscriptionPriceChangePct).div(100));
    simContracts = simContracts.map((c) => {
      if (c.status === "draft" || c.status === "cancelled") return c;
      const newSubSsp = new Decimal(c.subscription_ssp)
        .times(subMult)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toNumber();
      const deltaSub = new Decimal(newSubSsp).minus(c.subscription_ssp);
      const newTp = Decimal.max(1000, new Decimal(c.transaction_price).plus(deltaSub))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toNumber();
      const ratio = c.transaction_price > 0 ? newTp / c.transaction_price : 1;
      return {
        ...c,
        subscription_ssp: newSubSsp,
        transaction_price: newTp,
        amount_received: new Decimal(c.amount_received)
          .times(ratio)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
          .toNumber(),
      };
    });
    simCash = simCash.map((t) => {
      if (t.transaction_type === "receipt" && t.category === "subscription_collection") {
        return {
          ...t,
          amount: new Decimal(t.amount)
            .times(subMult)
            .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
            .toNumber(),
        };
      }
      return t;
    });
  }

  // 2. Apply Subscriber Growth %
  if (inputs.subscriberGrowthPct > 0) {
    const activePool = simContracts.filter((c) => c.status === "active");
    const extraCount = Math.round((activePool.length * inputs.subscriberGrowthPct) / 100);
    for (let i = 0; i < extraCount && activePool.length > 0; i++) {
      const template = activePool[i % activePool.length];
      const newId = `sim-contract-${i + 1}`;
      simContracts.push({
        ...template,
        id: newId,
        contract_code: `SIM-${String(i + 1).padStart(3, "0")}`,
      });
      const linkedCash = simCash.filter((t) => t.contract_id === template.id);
      for (const tx of linkedCash) {
        simCash.push({
          ...tx,
          id: `sim-tx-${i + 1}-${tx.id}`,
          contract_id: newId,
        });
      }
    }
  } else if (inputs.subscriberGrowthPct < 0) {
    const activeList = simContracts.filter((c) => c.status === "active");
    const dropCount = Math.min(
      activeList.length,
      Math.round((activeList.length * Math.abs(inputs.subscriberGrowthPct)) / 100)
    );
    const dropIds = new Set(activeList.slice(0, dropCount).map((c) => c.id));
    simContracts = simContracts.filter((c) => !dropIds.has(c.id));
    simCash = simCash.filter((t) => !t.contract_id || !dropIds.has(t.contract_id));
  }

  // 3. Simulate Month-7 Cancellations
  if (inputs.simulateMonth7CancellationCount > 0) {
    const month7 = periodMonths[6] ?? periodMonths[periodMonths.length - 1];
    const cancelDate = `${month7}-15`;
    let cancelledSoFar = 0;
    simContracts = simContracts.map((c) => {
      if (c.status === "active" && cancelledSoFar < inputs.simulateMonth7CancellationCount) {
        cancelledSoFar++;
        const settlement = calculateCancellationSettlement(c, cancelDate, "pro_rata_refund");
        if (settlement.refundAmount > 0) {
          simCash.push({
            id: `sim-refund-${c.id}`,
            description: `Simulated Month-7 cancellation refund (${c.contract_code})`,
            transaction_type: "payment",
            category: "refund",
            amount: settlement.refundAmount,
            transaction_date: cancelDate,
            customer_id: c.customer_id,
            contract_id: c.id,
            created_at: new Date().toISOString(),
          });
        }
        return {
          ...c,
          status: "cancelled",
          cancelled_at: cancelDate,
          cancellation_reason: "Simulated Month-7 cancellation",
          refund_policy: "pro_rata_refund",
          refund_amount: settlement.refundAmount,
        };
      }
      return c;
    });
  }

  // 4. Maintenance Cost % change
  if (inputs.maintenanceCostChangePct !== 0) {
    const mult = new Decimal(1).plus(new Decimal(inputs.maintenanceCostChangePct).div(100));
    simExpenses = simExpenses.map((e) =>
      e.category === "battery_maintenance"
        ? { ...e, amount: new Decimal(e.amount).times(mult).toDecimalPlaces(2).toNumber() }
        : e
    );
    simCash = simCash.map((t) =>
      t.transaction_type === "payment" && t.category === "maintenance"
        ? { ...t, amount: new Decimal(t.amount).times(mult).toDecimalPlaces(2).toNumber() }
        : t
    );
  }

  // 5. Fixed Expense % change
  if (inputs.fixedExpenseChangePct !== 0) {
    const mult = new Decimal(1).plus(new Decimal(inputs.fixedExpenseChangePct).div(100));
    simExpenses = simExpenses.map((e) =>
      e.cost_type === "fixed"
        ? { ...e, amount: new Decimal(e.amount).times(mult).toDecimalPlaces(2).toNumber() }
        : e
    );
    simCash = simCash.map((t) =>
      t.transaction_type === "payment" &&
      (t.category === "salaries" ||
        t.category === "operating_expense" ||
        t.category === "marketing")
        ? { ...t, amount: new Decimal(t.amount).times(mult).toDecimalPlaces(2).toNumber() }
        : t
    );
  }

  // 6. Delayed customer payments (shifts customer receipts forward by ~1 month for 30+ days)
  if (inputs.paymentDelayDays >= 15) {
    const shiftMonths = Math.max(1, Math.round(inputs.paymentDelayDays / 30));
    simCash = simCash.map((t) => {
      if (t.transaction_type === "receipt") {
        const [y, m, d] = t.transaction_date.split("-").map(Number);
        const dt = new Date(y, m - 1 + shiftMonths, Math.min(28, d || 15));
        const newDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        return { ...t, transaction_date: newDate };
      }
      return t;
    });
  }

  // 7. Additional Equipment Purchases
  if (inputs.additionalEquipmentPurchase > 0) {
    const capexMonth = periodMonths[5] ?? periodMonths[0];
    simCash.push({
      id: "sim-capex-extra",
      description: "Simulated Additional EV Fleet / Charging Equipment Purchase",
      transaction_type: "payment",
      category: "equipment_purchase",
      amount: inputs.additionalEquipmentPurchase,
      transaction_date: `${capexMonth}-10`,
      customer_id: null,
      contract_id: null,
      created_at: new Date().toISOString(),
    });
  }

  const simMetrics = computeMetrics(
    simContracts,
    simExpenses,
    simCash,
    snapshot.business_settings,
    periodMonths
  );

  return {
    inputs,
    base: baseMetrics,
    simulated: simMetrics,
    deltas: {
      activeSubscribers: simMetrics.activeSubscribers - baseMetrics.activeSubscribers,
      totalRevenue: new Decimal(simMetrics.totalRevenue).minus(baseMetrics.totalRevenue).toDecimalPlaces(2).toNumber(),
      deferredRevenueEnding: new Decimal(simMetrics.deferredRevenueEnding)
        .minus(baseMetrics.deferredRevenueEnding)
        .toDecimalPlaces(2)
        .toNumber(),
      recurringContributionPerSub: new Decimal(simMetrics.recurringContributionPerSub)
        .minus(baseMetrics.recurringContributionPerSub)
        .toDecimalPlaces(2)
        .toNumber(),
      bepSubscribers:
        simMetrics.bepSubscribers !== null && baseMetrics.bepSubscribers !== null
          ? simMetrics.bepSubscribers - baseMetrics.bepSubscribers
          : null,
      endingCashBalance: new Decimal(simMetrics.endingCashBalance)
        .minus(baseMetrics.endingCashBalance)
        .toDecimalPlaces(2)
        .toNumber(),
      netProfit: new Decimal(simMetrics.netProfit).minus(baseMetrics.netProfit).toDecimalPlaces(2).toNumber(),
    },
    simulatedSnapshot: {
      contracts: simContracts,
      expenses: simExpenses,
      cashTransactions: simCash,
    },
  };
}
