"use client";

import React, { useMemo, useState } from "react";
import {
  RotateCcw,
  AlertTriangle,
  Info,
  Calculator,
  Scale,
  TrendingUp,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from "recharts";
import type { DatabaseSnapshot } from "@/types/accounting";
import { useAppContext } from "@/components/layout/app-context";
import { getFinancialYearMonths, formatINR, formatPercent } from "@/lib/utils/format";
import { buildRevenueRecordsForContracts } from "@/lib/calculations/revenue";
import {
  deriveRecurringDefaults,
  separateRecurringVsHardwareEconomics,
} from "@/lib/calculations/contribution";
import { calculateBreakEven } from "@/lib/calculations/break-even";
import { KpiCard } from "@/components/ui/kpi-card";
import { ExportActions } from "@/components/ui/export-actions";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from "@/components/ui/primitives";

export function ContributionBepClient({
  snapshot,
  mode = "contribution",
}: {
  snapshot: DatabaseSnapshot;
  mode?: "contribution" | "bep";
}) {
  const { financialYear } = useAppContext();
  const fyMonths = useMemo(() => getFinancialYearMonths(financialYear), [financialYear]);

  const revRecords = useMemo(
    () =>
      snapshot.revenue_records.length > 0
        ? snapshot.revenue_records
        : buildRevenueRecordsForContracts(snapshot.contracts, snapshot.cash_transactions),
    [snapshot]
  );

  const dbDefaults = useMemo(
    () => deriveRecurringDefaults(snapshot.contracts, revRecords, snapshot.expenses, fyMonths),
    [snapshot, revRecords, fyMonths]
  );

  const consolidated = useMemo(
    () => separateRecurringVsHardwareEconomics(revRecords, snapshot.expenses, fyMonths),
    [revRecords, snapshot.expenses, fyMonths]
  );

  const [sellingPrice, setSellingPrice] = useState<number>(dbDefaults.sellingPricePerMonth);
  const [variableCost, setVariableCost] = useState<number>(dbDefaults.variableCostPerSubscriber);
  const [fixedCost, setFixedCost] = useState<number>(dbDefaults.fixedMonthlyExpenses);
  const [subscribers, setSubscribers] = useState<number>(dbDefaults.activeSubscribers);
  const [targetProfit, setTargetProfit] = useState<number>(dbDefaults.targetProfit ?? 100000);

  const bep = useMemo(() => {
    try {
      return calculateBreakEven({
        sellingPricePerMonth: Math.max(0, sellingPrice),
        variableCostPerSubscriber: Math.max(0, variableCost),
        fixedMonthlyExpenses: Math.max(0, fixedCost),
        activeSubscribers: Math.max(0, subscribers),
        targetProfit: Math.max(0, targetProfit),
      });
    } catch {
      return null;
    }
  }, [sellingPrice, variableCost, fixedCost, subscribers, targetProfit]);

  const resetToLiveDb = () => {
    setSellingPrice(dbDefaults.sellingPricePerMonth);
    setVariableCost(dbDefaults.variableCostPerSubscriber);
    setFixedCost(dbDefaults.fixedMonthlyExpenses);
    setSubscribers(dbDefaults.activeSubscribers);
    setTargetProfit(dbDefaults.targetProfit ?? 100000);
  };

  const contributionReport = bep
    ? {
        title: "Subscription Contribution Statement",
        financialPeriod: financialYear,
        headers: ["Component", "Per Subscriber", "Monthly Total"],
        rows: [
          ["Active Subscribers", String(bep.activeSubscribers), String(bep.activeSubscribers)],
          ["Subscription Selling Price", formatINR(bep.sellingPricePerMonth), formatINR(bep.totalRevenue)],
          ["Less: Variable Cost", formatINR(bep.variableCostPerSubscriber), formatINR(bep.totalVariableCost)],
          ["Contribution", formatINR(bep.contributionPerSubscriber), formatINR(bep.totalContribution)],
          ["P/V Ratio", `${bep.pvRatioPct}%`, `${bep.pvRatioPct}%`],
          ["Less: Fixed Monthly Expenses", "—", formatINR(bep.fixedMonthlyExpenses)],
        ],
        totalsRow: ["Operating Profit", "—", formatINR(bep.operatingProfit)],
        formulaNotes: ["Contribution = Selling Price − Variable Cost", "P/V Ratio = Contribution ÷ Selling Price"],
        filenameBase: "RideShareEV-Contribution-Statement",
      }
    : null;
  const breakEvenReport = bep
    ? {
        title: "Break-Even & Margin of Safety",
        financialPeriod: financialYear,
        headers: ["Metric", "Value", "Formula"],
        rows: [
          ["Fixed Monthly Expenses", formatINR(bep.fixedMonthlyExpenses), "Fixed cost"],
          ["Contribution per Subscriber", formatINR(bep.contributionPerSubscriber), "Selling price − variable cost"],
          ["Break-Even Subscribers", String(bep.breakEvenSubscribers ?? "N/A"), "Ceiling(Fixed cost ÷ contribution)"],
          ["Break-Even Revenue", bep.breakEvenRevenue === null ? "N/A" : formatINR(bep.breakEvenRevenue), "Fixed cost ÷ P/V ratio"],
          ["Actual Active Subscribers", String(bep.activeSubscribers), "Current subscriber count"],
          ["Margin of Safety", String(bep.marginOfSafetySubscribers ?? "N/A"), "Actual subscribers − BEP subscribers"],
          ["Target Profit Subscribers", String(bep.targetProfitSubscribers ?? "N/A"), `Target profit: ${formatINR(bep.targetProfit)}`],
        ],
        filenameBase: "RideShareEV-Break-Even-Report",
      }
    : null;
  const exportReports = [contributionReport, breakEvenReport].filter(
    (report): report is NonNullable<typeof report> => report !== null
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#101827]">
            {mode === "bep"
              ? "Break-Even & Cost-Volume-Profit (CVP) Analysis"
              : "Marginal Costing, Contribution & Break-Even Analysis"}
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Interactive subscription unit economics initialized from live {financialYear} records.
            Adjust levers below to test Break-Even Point and Margin of Safety instantaneously.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportActions reports={exportReports} />
          <Button variant="outline" size="sm" onClick={resetToLiveDb}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Live Database Values
          </Button>
        </div>
      </div>

      {/* Warning banner distinguishing recurring vs consolidated */}
      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs text-slate-700">
        <Info className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
        <div>
          <strong>Scope Separation (Syllabus M2 + M4):</strong> The interactive CVP model below
          evaluates <strong>recurring monthly subscription economics</strong> strictly separated from
          one-time E-bike hardware delivery revenue and procurement COGS (shown in the
          Consolidated Reconciliation panel below).
        </div>
      </div>

      {/* Interactive Inputs + Results */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Subscription Costing Inputs</CardTitle>
            <CardDescription>
              Modify any parameter for instant marginal costing simulation
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="sp">Subscription Selling Price / Month (₹)</Label>
              <Input
                id="sp"
                type="number"
                min={0}
                step={50}
                value={sellingPrice}
                onChange={(e) => setSellingPrice(Math.max(0, Number(e.target.value)))}
              />
              <input
                type="range"
                min={500}
                max={5000}
                step={50}
                value={Math.min(5000, sellingPrice)}
                onChange={(e) => setSellingPrice(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#16A34A]"
              />
            </div>

            <div>
              <Label htmlFor="vc">Variable Cost / Subscriber / Month (₹)</Label>
              <Input
                id="vc"
                type="number"
                min={0}
                step={25}
                value={variableCost}
                onChange={(e) => setVariableCost(Math.max(0, Number(e.target.value)))}
              />
              <input
                type="range"
                min={0}
                max={3000}
                step={25}
                value={Math.min(3000, variableCost)}
                onChange={(e) => setVariableCost(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#0EA5E9]"
              />
            </div>

            <div>
              <Label htmlFor="fc">Total Fixed Monthly Expenses (₹)</Label>
              <Input
                id="fc"
                type="number"
                min={0}
                step={1000}
                value={fixedCost}
                onChange={(e) => setFixedCost(Math.max(0, Number(e.target.value)))}
              />
              <input
                type="range"
                min={10000}
                max={500000}
                step={5000}
                value={Math.min(500000, fixedCost)}
                onChange={(e) => setFixedCost(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#101827]"
              />
            </div>

            <div>
              <Label htmlFor="subs">Active Subscribers</Label>
              <Input
                id="subs"
                type="number"
                min={0}
                step={1}
                value={subscribers}
                onChange={(e) => setSubscribers(Math.max(0, Number(e.target.value)))}
              />
              <input
                type="range"
                min={0}
                max={500}
                step={1}
                value={Math.min(500, subscribers)}
                onChange={(e) => setSubscribers(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#16A34A]"
              />
            </div>

            <div>
              <Label htmlFor="tp">Monthly Target Profit (₹)</Label>
              <Input
                id="tp"
                type="number"
                min={0}
                step={5000}
                value={targetProfit}
                onChange={(e) => setTargetProfit(Math.max(0, Number(e.target.value)))}
              />
            </div>
          </CardContent>
        </Card>

        {/* Outputs & CVP Chart */}
        <div className="lg:col-span-8 space-y-6">
          {bep && !bep.isContributionPositive && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{bep.statusMessage}</span>
            </div>
          )}

          {bep && (
            <>
              <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
                <KpiCard
                  title="Contribution / Subscriber"
                  value={formatINR(bep.contributionPerSubscriber)}
                  subtitle={`C = S − V (${formatPercent(bep.pvRatioPct)} P/V)`}
                  icon={Calculator}
                  accent={bep.isContributionPositive ? "emerald" : "red"}
                />
                <KpiCard
                  title="Break-Even Subscribers"
                  value={
                    bep.breakEvenSubscribers !== null
                      ? `${bep.breakEvenSubscribers} subs`
                      : "N/A"
                  }
                  subtitle={
                    bep.breakEvenRevenue !== null
                      ? `BEP Sales: ${formatINR(bep.breakEvenRevenue)}`
                      : "Invalid contribution"
                  }
                  icon={Scale}
                  accent="navy"
                />
                <KpiCard
                  title="Margin of Safety"
                  value={
                    bep.marginOfSafetySubscribers !== null
                      ? `${bep.marginOfSafetySubscribers} subs`
                      : "N/A"
                  }
                  subtitle={
                    bep.marginOfSafetyPct !== null
                      ? `${formatPercent(bep.marginOfSafetyPct)} of sales`
                      : "—"
                  }
                  icon={TrendingUp}
                  accent={
                    (bep.marginOfSafetySubscribers ?? -1) >= 0 ? "sky" : "amber"
                  }
                />
                <KpiCard
                  title="Monthly Operating Profit"
                  value={formatINR(bep.operatingProfit)}
                  subtitle={
                    bep.targetProfitSubscribers !== null
                      ? `Target (${formatINR(targetProfit)}): ${bep.targetProfitSubscribers} subs`
                      : "Target unattainable"
                  }
                  accent={bep.operatingProfit >= 0 ? "emerald" : "red"}
                />
              </div>

              {/* CVP Chart */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Cost-Volume-Profit (Break-Even) Chart</CardTitle>
                      <CardDescription>{bep.statusMessage}</CardDescription>
                    </div>
                    <Badge
                      variant={
                        (bep.marginOfSafetySubscribers ?? -1) >= 0 ? "success" : "warning"
                      }
                    >
                      {(bep.marginOfSafetySubscribers ?? -1) >= 0
                        ? "Profit Zone"
                        : "Loss Zone"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={bep.chartPoints}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="subscribers"
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        label={{
                          value: "Active Subscribers",
                          position: "insideBottom",
                          offset: -3,
                          fontSize: 11,
                        }}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                      />
                      <Tooltip
                        formatter={(v) => formatINR(Number(v ?? 0))}
                        labelFormatter={(l) => `${l} Subscribers`}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line
                        type="monotone"
                        dataKey="revenue"
                        name="Subscription Revenue"
                        stroke="#16A34A"
                        strokeWidth={2.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="totalCost"
                        name="Total Cost (Fixed + Variable)"
                        stroke="#DC2626"
                        strokeWidth={2.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="fixedCost"
                        name="Fixed Cost"
                        stroke="#64748B"
                        strokeDasharray="5 5"
                        strokeWidth={1.5}
                      />
                      {bep.breakEvenSubscribers !== null && (
                        <ReferenceLine
                          x={bep.breakEvenSubscribers}
                          stroke="#0EA5E9"
                          strokeDasharray="4 4"
                          label={{
                            value: `BEP: ${bep.breakEvenSubscribers}`,
                            fill: "#0EA5E9",
                            fontSize: 11,
                            position: "top",
                          }}
                        />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* Formula Breakdown + Consolidated Separation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {bep && (
          <Card>
            <CardHeader>
              <CardTitle>Marginal Costing Statement & Formula Proof</CardTitle>
            </CardHeader>
            <CardContent className="text-xs space-y-2 tabular-nums">
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-[#64748B]">
                  Subscription Sales ({bep.activeSubscribers} × {formatINR(bep.sellingPricePerMonth)})
                </span>
                <span className="font-medium">{formatINR(bep.totalRevenue)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-[#64748B]">
                  Less: Variable Costs ({bep.activeSubscribers} ×{" "}
                  {formatINR(bep.variableCostPerSubscriber)})
                </span>
                <span className="font-medium text-red-600">
                  −{formatINR(bep.totalVariableCost)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b font-semibold">
                <span>Total Monthly Contribution (P/V: {formatPercent(bep.pvRatioPct)})</span>
                <span className="text-[#16A34A]">{formatINR(bep.totalContribution)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-[#64748B]">Less: Fixed Monthly Expenses</span>
                <span className="font-medium text-red-600">
                  −{formatINR(bep.fixedMonthlyExpenses)}
                </span>
              </div>
              <div className="flex justify-between py-2 font-bold text-sm">
                <span>Monthly Operating Profit / (Loss)</span>
                <span className={bep.operatingProfit >= 0 ? "text-[#16A34A]" : "text-red-600"}>
                  {formatINR(bep.operatingProfit)}
                </span>
              </div>
              <div className="rounded-lg bg-slate-50 border p-3 text-[11px] space-y-1 text-[#64748B]">
                <div>
                  • <strong>BEP Formula:</strong> ⌈Fixed Cost ÷ Contribution/sub⌉ = ⌈
                  {formatINR(bep.fixedMonthlyExpenses)} ÷ {formatINR(bep.contributionPerSubscriber)}
                  ⌉ = <strong className="text-[#101827]">{bep.breakEvenSubscribers ?? "N/A"}</strong>
                </div>
                <div>
                  • <strong>Target Profit Subscribers:</strong> ⌈(Fixed Cost + Target Profit) ÷ C⌉ ={" "}
                  <strong className="text-[#101827]">{bep.targetProfitSubscribers ?? "N/A"}</strong>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Consolidated Business Profitability Reconciliation ({financialYear})</CardTitle>
            <CardDescription>
              Separates recurring subscription margin from one-time E-bike hardware delivery economics
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs space-y-2 tabular-nums">
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-[#64748B]">Recurring Subscription Revenue (Over Time)</span>
              <span className="font-medium">{formatINR(consolidated.recurringSubscriptionRevenue)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-[#64748B]">Less: Recurring Variable Maintenance & Ops</span>
              <span className="text-red-600">−{formatINR(consolidated.recurringVariableCosts)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b font-semibold">
              <span>Recurring Subscription Contribution</span>
              <span className="text-[#16A34A]">{formatINR(consolidated.recurringContribution)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-[#64748B]">One-Time E-Bike Revenue (Point in Time)</span>
              <span className="font-medium">{formatINR(consolidated.oneTimeBikeRevenue)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-[#64748B]">Less: E-Bike Procurement COGS</span>
              <span className="text-red-600">−{formatINR(consolidated.oneTimeBikeCosts)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b font-semibold">
              <span>One-Time Hardware Margin</span>
              <span className="text-[#0EA5E9]">{formatINR(consolidated.oneTimeBikeMargin)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-[#64748B]">Less: Annual Fixed Operating Expenses</span>
              <span className="text-red-600">−{formatINR(consolidated.fixedOperatingExpenses)}</span>
            </div>
            <div className="flex justify-between py-2 font-bold text-sm">
              <span>Consolidated EBITDA (Before Depr. & Tax)</span>
              <span
                className={
                  consolidated.consolidatedOperatingProfitBeforeDepTax >= 0
                    ? "text-[#16A34A]"
                    : "text-red-600"
                }
              >
                {formatINR(consolidated.consolidatedOperatingProfitBeforeDepTax)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
