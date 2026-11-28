import Decimal from "decimal.js";
import type { Contract, Expense, RevenueRecord } from "@/types/accounting";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

export interface ContributionInput {
  sellingPricePerMonth: number;
  variableCostPerSubscriber: number;
  fixedMonthlyExpenses: number;
  activeSubscribers: number;
  targetProfit?: number;
}

export interface ContributionAnalysis {
  sellingPricePerMonth: number;
  variableCostPerSubscriber: number;
  fixedMonthlyExpenses: number;
  activeSubscribers: number;
  targetProfit: number;
  contributionPerSubscriber: number;
  pvRatioPct: number;
  totalRevenue: number;
  totalVariableCost: number;
  totalContribution: number;
  operatingProfit: number;
  isContributionPositive: boolean;
}

export interface ConsolidatedEconomicsSummary {
  recurringSubscriptionRevenue: number;
  recurringVariableCosts: number;
  recurringContribution: number;
  oneTimeBikeRevenue: number;
  oneTimeBikeCosts: number;
  oneTimeBikeMargin: number;
  fixedOperatingExpenses: number;
  consolidatedContribution: number;
  consolidatedOperatingProfitBeforeDepTax: number;
}

function r2(d: Decimal): number {
  return d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function calculateContribution(input: ContributionInput): ContributionAnalysis {
  const {
    sellingPricePerMonth,
    variableCostPerSubscriber,
    fixedMonthlyExpenses,
    activeSubscribers,
    targetProfit = 0,
  } = input;

  if (
    sellingPricePerMonth < 0 ||
    variableCostPerSubscriber < 0 ||
    fixedMonthlyExpenses < 0 ||
    activeSubscribers < 0 ||
    targetProfit < 0
  ) {
    throw new Error("Contribution inputs cannot be negative.");
  }

  const sp = new Decimal(sellingPricePerMonth);
  const vc = new Decimal(variableCostPerSubscriber);
  const fc = new Decimal(fixedMonthlyExpenses);
  const subs = new Decimal(activeSubscribers);
  const tp = new Decimal(targetProfit);

  const contributionPerSub = sp.minus(vc);
  const pvRatio = sp.gt(0) ? contributionPerSub.div(sp).times(100) : new Decimal(0);
  const totalRevenue = sp.times(subs);
  const totalVariableCost = vc.times(subs);
  const totalContribution = contributionPerSub.times(subs);
  const operatingProfit = totalContribution.minus(fc);

  return {
    sellingPricePerMonth: r2(sp),
    variableCostPerSubscriber: r2(vc),
    fixedMonthlyExpenses: r2(fc),
    activeSubscribers: subs.toNumber(),
    targetProfit: r2(tp),
    contributionPerSubscriber: r2(contributionPerSub),
    pvRatioPct: r2(pvRatio),
    totalRevenue: r2(totalRevenue),
    totalVariableCost: r2(totalVariableCost),
    totalContribution: r2(totalContribution),
    operatingProfit: r2(operatingProfit),
    isContributionPositive: contributionPerSub.gt(0),
  };
}

export function separateRecurringVsHardwareEconomics(
  revenueRecords: RevenueRecord[],
  expenses: Expense[],
  periodMonths: string[]
): ConsolidatedEconomicsSummary {
  const monthSet = new Set(periodMonths);

  let subRev = new Decimal(0);
  let bikeRev = new Decimal(0);

  for (const r of revenueRecords) {
    if (!monthSet.has(r.period_month)) continue;
    subRev = subRev.plus(r.subscription_revenue).plus(r.adjustments);
    bikeRev = bikeRev.plus(r.bike_revenue);
  }

  let recurringVar = new Decimal(0);
  let bikeVar = new Decimal(0);
  let fixedOps = new Decimal(0);

  for (const e of expenses) {
    const m = e.expense_date.slice(0, 7);
    if (!monthSet.has(m)) continue;
    if (e.cost_type === "fixed") {
      fixedOps = fixedOps.plus(e.amount);
    } else if (e.category === "bike_procurement") {
      bikeVar = bikeVar.plus(e.amount);
    } else {
      recurringVar = recurringVar.plus(e.amount);
    }
  }

  const recurringContribution = subRev.minus(recurringVar);
  const bikeMargin = bikeRev.minus(bikeVar);
  const consolidatedContribution = recurringContribution.plus(bikeMargin);
  const operatingProfit = consolidatedContribution.minus(fixedOps);

  return {
    recurringSubscriptionRevenue: r2(subRev),
    recurringVariableCosts: r2(recurringVar),
    recurringContribution: r2(recurringContribution),
    oneTimeBikeRevenue: r2(bikeRev),
    oneTimeBikeCosts: r2(bikeVar),
    oneTimeBikeMargin: r2(bikeMargin),
    fixedOperatingExpenses: r2(fixedOps),
    consolidatedContribution: r2(consolidatedContribution),
    consolidatedOperatingProfitBeforeDepTax: r2(operatingProfit),
  };
}

export function deriveRecurringDefaults(
  contracts: Contract[],
  revenueRecords: RevenueRecord[],
  expenses: Expense[],
  periodMonths: string[]
): ContributionInput {
  const activeContracts = contracts.filter((c) => c.status === "active");
  const activeCount = activeContracts.length;

  const monthSet = new Set(periodMonths);
  const monthsWithData = new Set<string>();
  let totalSubRev = new Decimal(0);
  for (const r of revenueRecords) {
    if (monthSet.has(r.period_month) && r.subscription_revenue > 0) {
      totalSubRev = totalSubRev.plus(r.subscription_revenue);
      monthsWithData.add(r.period_month);
    }
  }

  let totalFixed = new Decimal(0);
  let totalRecurringVar = new Decimal(0);
  for (const e of expenses) {
    const m = e.expense_date.slice(0, 7);
    if (!monthSet.has(m)) continue;
    if (e.cost_type === "fixed") {
      totalFixed = totalFixed.plus(e.amount);
    } else if (e.category !== "bike_procurement") {
      totalRecurringVar = totalRecurringVar.plus(e.amount);
    }
  }

  const activeMonthCount = Math.max(1, monthsWithData.size);
  const avgMonthlyFixed = totalFixed.div(activeMonthCount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  // Average monthly subscription price per active subscriber
  let avgSubPrice = new Decimal(1500);
  if (activeContracts.length > 0) {
    const sumMonthly = activeContracts.reduce((acc, c) => {
      const totalSsp = c.bike_ssp + c.subscription_ssp;
      const subAlloc =
        totalSsp > 0
          ? new Decimal(c.transaction_price).times(c.subscription_ssp).div(totalSsp)
          : new Decimal(0);
      return acc.plus(subAlloc.div(Math.max(1, c.duration_months)));
    }, new Decimal(0));
    avgSubPrice = sumMonthly.div(activeContracts.length).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }

  const subscriberMonths = Math.max(1, activeCount * activeMonthCount);
  const avgVarPerSub = totalRecurringVar
    .div(subscriberMonths)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    sellingPricePerMonth: avgSubPrice.gt(0) ? avgSubPrice.toNumber() : 1500,
    variableCostPerSubscriber: avgVarPerSub.toNumber(),
    fixedMonthlyExpenses: avgMonthlyFixed.toNumber(),
    activeSubscribers: activeCount,
    targetProfit: 100000,
  };
}
