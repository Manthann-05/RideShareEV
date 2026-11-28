import Decimal from "decimal.js";
import {
  calculateContribution,
  type ContributionAnalysis,
  type ContributionInput,
} from "./contribution";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

export interface BreakEvenAnalysis extends ContributionAnalysis {
  breakEvenSubscribers: number | null;
  rawBreakEvenSubscribers: number | null;
  breakEvenRevenue: number | null;
  marginOfSafetySubscribers: number | null;
  marginOfSafetyRevenue: number | null;
  marginOfSafetyPct: number | null;
  targetProfitSubscribers: number | null;
  chartPoints: Array<{
    subscribers: number;
    revenue: number;
    fixedCost: number;
    totalCost: number;
    profit: number;
  }>;
  statusMessage: string;
}

function r2(d: Decimal): number {
  return d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

export function calculateBreakEven(input: ContributionInput): BreakEvenAnalysis {
  const base = calculateContribution(input);

  const fc = new Decimal(base.fixedMonthlyExpenses);
  const sp = new Decimal(base.sellingPricePerMonth);
  const vc = new Decimal(base.variableCostPerSubscriber);
  const contrib = new Decimal(base.contributionPerSubscriber);
  const pvRatioDec = sp.gt(0) ? contrib.div(sp) : new Decimal(0);
  const tp = new Decimal(base.targetProfit);

  if (contrib.lte(0)) {
    const maxSubs = Math.max(50, base.activeSubscribers * 2);
    const step = Math.max(10, Math.round(maxSubs / 8));
    const chartPoints = [];
    for (let s = 0; s <= maxSubs; s += step) {
      const rev = sp.times(s);
      const tc = fc.plus(vc.times(s));
      chartPoints.push({
        subscribers: s,
        revenue: r2(rev),
        fixedCost: r2(fc),
        totalCost: r2(tc),
        profit: r2(rev.minus(tc)),
      });
    }
    return {
      ...base,
      breakEvenSubscribers: null,
      rawBreakEvenSubscribers: null,
      breakEvenRevenue: null,
      marginOfSafetySubscribers: null,
      marginOfSafetyRevenue: null,
      marginOfSafetyPct: null,
      targetProfitSubscribers: null,
      chartPoints,
      statusMessage:
        "Break-even is not achievable because Contribution per subscriber (Selling Price − Variable Cost) is zero or negative.",
    };
  }

  const rawBep = fc.div(contrib);
  const bepSubscribers = Math.ceil(rawBep.toNumber());
  const bepSales = pvRatioDec.gt(0) ? r2(fc.div(pvRatioDec)) : 0;

  const mosSubscribers = base.activeSubscribers - bepSubscribers;
  const mosRevenue = r2(new Decimal(mosSubscribers).times(sp));
  const mosPct =
    base.totalRevenue > 0 ? r2(new Decimal(mosRevenue).div(base.totalRevenue).times(100)) : 0;

  const rawTargetSubs = fc.plus(tp).div(contrib);
  const targetProfitSubscribers = Math.ceil(rawTargetSubs.toNumber());

  // Build CVP chart points around 0, BEP, active subscribers, and ~1.6x max
  const maxAxis = Math.max(bepSubscribers * 1.6, base.activeSubscribers * 1.4, 50);
  const pointSet = new Set<number>([0, bepSubscribers, base.activeSubscribers]);
  const increments = 8;
  const step = Math.max(1, Math.round(maxAxis / increments));
  for (let s = step; s <= maxAxis; s += step) {
    pointSet.add(s);
  }
  const sortedSubs = Array.from(pointSet).sort((a, b) => a - b);

  const chartPoints = sortedSubs.map((s) => {
    const rev = sp.times(s);
    const tc = fc.plus(vc.times(s));
    return {
      subscribers: s,
      revenue: r2(rev),
      fixedCost: r2(fc),
      totalCost: r2(tc),
      profit: r2(rev.minus(tc)),
    };
  });

  const statusMessage =
    mosSubscribers >= 0
      ? `Operating above break-even by ${mosSubscribers} subscribers (Margin of Safety).`
      : `Operating below break-even by ${Math.abs(mosSubscribers)} subscribers.`;

  return {
    ...base,
    breakEvenSubscribers: bepSubscribers,
    rawBreakEvenSubscribers: r2(rawBep),
    breakEvenRevenue: bepSales,
    marginOfSafetySubscribers: mosSubscribers,
    marginOfSafetyRevenue: mosRevenue,
    marginOfSafetyPct: mosPct,
    targetProfitSubscribers,
    chartPoints,
    statusMessage,
  };
}
