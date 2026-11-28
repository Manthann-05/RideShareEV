"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, Info, Sparkles, TrendingDown, Minus } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import type { DatabaseSnapshot } from "@/types/accounting";
import { useAppContext } from "@/components/layout/app-context";
import { formatINR, formatINRCompact, getFinancialYearMonths } from "@/lib/utils/format";
import {
  runScenarioSimulation,
  SCENARIO_PRESETS,
  type ScenarioInputs,
} from "@/lib/calculations/scenarios";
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

export function ScenariosClient({ snapshot }: { snapshot: DatabaseSnapshot }) {
  const { financialYear } = useAppContext();
  const fyMonths = useMemo(() => getFinancialYearMonths(financialYear), [financialYear]);
  const [inputs, setInputs] = useState<ScenarioInputs>(SCENARIO_PRESETS.optimistic);

  const result = useMemo(
    () => runScenarioSimulation(snapshot, inputs, fyMonths),
    [snapshot, inputs, fyMonths]
  );

  const applyPreset = (preset: "optimistic" | "base" | "pessimistic") => {
    setInputs({ ...SCENARIO_PRESETS[preset] });
  };

  const updateField = <K extends keyof ScenarioInputs>(key: K, value: ScenarioInputs[K]) => {
    setInputs((prev) => ({ ...prev, preset: "custom", [key]: value }));
  };

  const chartData = [
    {
      metric: "Total Revenue",
      Base: result.base.totalRevenue,
      Simulated: result.simulated.totalRevenue,
    },
    {
      metric: "Deferred Rev.",
      Base: result.base.deferredRevenueEnding,
      Simulated: result.simulated.deferredRevenueEnding,
    },
    {
      metric: "Ending Cash",
      Base: result.base.endingCashBalance,
      Simulated: result.simulated.endingCashBalance,
    },
    {
      metric: "Net Profit",
      Base: result.base.netProfit,
      Simulated: result.simulated.netProfit,
    },
  ];
  const scenarioReport = {
    title: `Scenario Comparison — ${inputs.preset}`,
    financialPeriod: financialYear,
    headers: ["Metric", "Base", "Simulated", "Impact"],
    rows: [
      [
        "Active Subscribers",
        String(result.base.activeSubscribers),
        String(result.simulated.activeSubscribers),
        String(result.deltas.activeSubscribers),
      ],
      [
        "Total Recognised Revenue",
        formatINR(result.base.totalRevenue),
        formatINR(result.simulated.totalRevenue),
        formatINR(result.deltas.totalRevenue),
      ],
      [
        "Closing Deferred Revenue",
        formatINR(result.base.deferredRevenueEnding),
        formatINR(result.simulated.deferredRevenueEnding),
        formatINR(result.deltas.deferredRevenueEnding),
      ],
      [
        "Contribution per Subscriber",
        formatINR(result.base.recurringContributionPerSub),
        formatINR(result.simulated.recurringContributionPerSub),
        formatINR(result.deltas.recurringContributionPerSub),
      ],
      [
        "Break-Even Subscribers",
        String(result.base.bepSubscribers ?? "N/A"),
        String(result.simulated.bepSubscribers ?? "N/A"),
        String(result.deltas.bepSubscribers ?? 0),
      ],
      [
        "Ending Cash",
        formatINR(result.base.endingCashBalance),
        formatINR(result.simulated.endingCashBalance),
        formatINR(result.deltas.endingCashBalance),
      ],
      [
        "Projected Net Profit",
        formatINR(result.base.netProfit),
        formatINR(result.simulated.netProfit),
        formatINR(result.deltas.netProfit),
      ],
    ],
    filenameBase: `RideShareEV-Scenario-${inputs.preset}`,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#101827]">
            Financial Scenario Simulator — {financialYear}
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Non-destructive stress testing. Test growth, pricing shocks, Month-7 cancellations,
            payment delays, and capex without altering persisted records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ExportActions reports={[scenarioReport]} />
          <Button
            size="sm"
            variant={inputs.preset === "optimistic" ? "emerald" : "outline"}
            onClick={() => applyPreset("optimistic")}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Optimistic (+30% Subs, +10% Price)
          </Button>
          <Button
            size="sm"
            variant={inputs.preset === "base" ? "primary" : "outline"}
            onClick={() => applyPreset("base")}
          >
            <Minus className="h-3.5 w-3.5" />
            Base Case
          </Button>
          <Button
            size="sm"
            variant={inputs.preset === "pessimistic" ? "danger" : "outline"}
            onClick={() => applyPreset("pessimistic")}
          >
            <TrendingDown className="h-3.5 w-3.5" />
            Pessimistic (-20% Subs, -10% Price)
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-slate-700">
        <Info className="h-4 w-4 text-[#0EA5E9] shrink-0" />
        <span>
          <strong>Sandbox Isolation:</strong> Saved database records remain untouched during
          simulation. Use presets or customize any lever below.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls */}
        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Simulation Levers</CardTitle>
              <CardDescription>All percentages & shocks are editable</CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={() => applyPreset("base")}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div>
              <Label htmlFor="growth">Subscriber Growth (%)</Label>
              <Input
                id="growth"
                type="number"
                value={inputs.subscriberGrowthPct}
                onChange={(e) => updateField("subscriberGrowthPct", Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="price">Subscription Price Change (%)</Label>
              <Input
                id="price"
                type="number"
                value={inputs.subscriptionPriceChangePct}
                onChange={(e) => updateField("subscriptionPriceChangePct", Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="maint">Maintenance Cost Change (%)</Label>
              <Input
                id="maint"
                type="number"
                value={inputs.maintenanceCostChangePct}
                onChange={(e) => updateField("maintenanceCostChangePct", Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="fixed">Fixed Expense Change (%)</Label>
              <Input
                id="fixed"
                type="number"
                value={inputs.fixedExpenseChangePct}
                onChange={(e) => updateField("fixedExpenseChangePct", Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="delay">Delayed Customer Payments (Days)</Label>
              <Input
                id="delay"
                type="number"
                min={0}
                max={90}
                step={15}
                value={inputs.paymentDelayDays}
                onChange={(e) => updateField("paymentDelayDays", Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="m7cancel">Simulate Month-7 Cancellations (Contracts)</Label>
              <Input
                id="m7cancel"
                type="number"
                min={0}
                max={20}
                value={inputs.simulateMonth7CancellationCount}
                onChange={(e) =>
                  updateField("simulateMonth7CancellationCount", Math.max(0, Number(e.target.value)))
                }
              />
            </div>
            <div>
              <Label htmlFor="capex">Additional Equipment Purchase (₹)</Label>
              <Input
                id="capex"
                type="number"
                min={0}
                step={25000}
                value={inputs.additionalEquipmentPurchase}
                onChange={(e) =>
                  updateField("additionalEquipmentPurchase", Math.max(0, Number(e.target.value)))
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Comparison Table + Chart */}
        <div className="lg:col-span-8 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Before vs After Financial Impact</CardTitle>
                  <CardDescription>
                    Comparing baseline saved ledger against simulated scenario
                  </CardDescription>
                </div>
                <Badge variant="info" className="capitalize">
                  {inputs.preset} Scenario
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-slate-50 border-b text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5">Financial Metric</th>
                      <th className="px-4 py-2.5 text-right">Base (Saved)</th>
                      <th className="px-4 py-2.5 text-right">Simulated</th>
                      <th className="px-4 py-2.5 text-right">Impact (Δ)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {[
                      {
                        label: "Active Subscribers",
                        base: `${result.base.activeSubscribers}`,
                        sim: `${result.simulated.activeSubscribers}`,
                        delta: result.deltas.activeSubscribers,
                        isCount: true,
                      },
                      {
                        label: "Total Recognised Revenue (FY)",
                        base: formatINR(result.base.totalRevenue),
                        sim: formatINR(result.simulated.totalRevenue),
                        delta: result.deltas.totalRevenue,
                      },
                      {
                        label: "Closing Deferred Revenue",
                        base: formatINR(result.base.deferredRevenueEnding),
                        sim: formatINR(result.simulated.deferredRevenueEnding),
                        delta: result.deltas.deferredRevenueEnding,
                      },
                      {
                        label: "Contribution / Subscriber / Month",
                        base: formatINR(result.base.recurringContributionPerSub),
                        sim: formatINR(result.simulated.recurringContributionPerSub),
                        delta: result.deltas.recurringContributionPerSub,
                      },
                      {
                        label: "Break-Even Subscribers",
                        base:
                          result.base.bepSubscribers !== null
                            ? `${result.base.bepSubscribers} subs`
                            : "N/A",
                        sim:
                          result.simulated.bepSubscribers !== null
                            ? `${result.simulated.bepSubscribers} subs`
                            : "N/A",
                        delta: result.deltas.bepSubscribers ?? 0,
                        isCount: true,
                        invertColor: true,
                      },
                      {
                        label: "Ending Cash Balance",
                        base: formatINR(result.base.endingCashBalance),
                        sim: formatINR(result.simulated.endingCashBalance),
                        delta: result.deltas.endingCashBalance,
                      },
                      {
                        label: "Projected Net Profit",
                        base: formatINR(result.base.netProfit),
                        sim: formatINR(result.simulated.netProfit),
                        delta: result.deltas.netProfit,
                      },
                      {
                        label: "Balance Sheet Total Assets",
                        base: formatINR(result.base.totalAssets),
                        sim: formatINR(result.simulated.totalAssets),
                        delta: result.simulated.totalAssets - result.base.totalAssets,
                      },
                    ].map((row) => {
                      const positiveGood = row.invertColor ? row.delta <= 0 : row.delta >= 0;
                      return (
                        <tr key={row.label} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-medium">{row.label}</td>
                          <td className="px-4 py-2.5 text-right">{row.base}</td>
                          <td className="px-4 py-2.5 text-right font-semibold">{row.sim}</td>
                          <td
                            className={`px-4 py-2.5 text-right font-semibold ${
                              row.delta === 0
                                ? "text-[#64748B]"
                                : positiveGood
                                ? "text-[#16A34A]"
                                : "text-red-600"
                            }`}
                          >
                            {row.delta > 0 ? "+" : ""}
                            {row.isCount ? row.delta : formatINR(row.delta)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Base vs Simulated Comparison Chart</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#64748B" }}
                    tickFormatter={(v) => formatINRCompact(v)}
                  />
                  <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Base" fill="#64748B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Simulated" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
