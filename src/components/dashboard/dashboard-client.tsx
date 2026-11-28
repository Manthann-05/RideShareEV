"use client";

import React, { useMemo, useState } from "react";
import {
  Users,
  UserCheck,
  UserX,
  FileSpreadsheet,
  TrendingUp,
  Clock,
  Calculator,
  Scale,
  Wallet,
  BadgeIndianRupee,
  Info,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ComposedChart,
} from "recharts";
import type { DatabaseSnapshot } from "@/types/accounting";
import { useAppContext } from "@/components/layout/app-context";
import {
  formatINR,
  formatINRCompact,
  formatMonthLabel,
  getFinancialYearMonths,
} from "@/lib/utils/format";
import { buildRevenueRecordsForContracts } from "@/lib/calculations/revenue";
import { deriveRecurringDefaults } from "@/lib/calculations/contribution";
import { calculateBreakEven } from "@/lib/calculations/break-even";
import { buildCashBudget } from "@/lib/calculations/cash-budget";
import { generateFinancialStatements } from "@/lib/calculations/financial-statements";
import { KpiCard } from "@/components/ui/kpi-card";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SelectInput,
} from "@/components/ui/primitives";

const CHART_COLORS = {
  navy: "#101827",
  emerald: "#16A34A",
  sky: "#0EA5E9",
  slate: "#64748B",
  amber: "#D97706",
  red: "#DC2626",
};

export function DashboardClient({ snapshot }: { snapshot: DatabaseSnapshot }) {
  const { financialYear } = useAppContext();
  const fyMonths = useMemo(() => getFinancialYearMonths(financialYear), [financialYear]);
  const [viewScope, setViewScope] = useState<"annual" | string>("annual");

  const analytics = useMemo(() => {
    const revRecords =
      snapshot.revenue_records.length > 0
        ? snapshot.revenue_records
        : buildRevenueRecordsForContracts(snapshot.contracts, snapshot.cash_transactions);

    const activeMonths = viewScope === "annual" ? fyMonths : [viewScope];
    const activeMonthSet = new Set(activeMonths);

    const statements = generateFinancialStatements({
      contracts: snapshot.contracts,
      revenueRecords: revRecords,
      expenses: snapshot.expenses,
      cashTransactions: snapshot.cash_transactions,
      settings: { ...snapshot.business_settings, financial_year: financialYear },
      periodMonths: fyMonths,
    });

    const cashBudget = buildCashBudget(
      snapshot.business_settings.opening_cash,
      snapshot.cash_transactions,
      fyMonths,
      snapshot.business_settings.min_cash_alert_threshold
    );

    const contribInput = deriveRecurringDefaults(
      snapshot.contracts,
      revRecords,
      snapshot.expenses,
      fyMonths
    );
    const bep = calculateBreakEven(contribInput);

    // Filter contracts belonging to FY or active
    const totalCustomers = snapshot.customers.length;
    const activeSubscribers = snapshot.contracts.filter((c) => c.status === "active").length;
    const cancelledSubscribers = snapshot.contracts.filter((c) => c.status === "cancelled").length;
    const totalContractValue = snapshot.contracts
      .filter((c) => c.status !== "draft")
      .reduce((acc, c) => acc + c.transaction_price, 0);

    // Period totals (either full FY or selected single month)
    const selectedMonthlyStatement =
      viewScope === "annual"
        ? null
        : statements.monthlyStatements.find((m) => m.periodMonth === viewScope) ?? null;

    const revenueRecognised = selectedMonthlyStatement
      ? selectedMonthlyStatement.pnl.totalRevenue
      : statements.annualPnL.totalRevenue;

    const deferredRevenue = selectedMonthlyStatement
      ? selectedMonthlyStatement.balanceSheet.liabilities.contractLiabilities
      : statements.annualBalanceSheet.liabilities.contractLiabilities;

    const currentCashBalance =
      viewScope === "annual"
        ? cashBudget.closingCash
        : cashBudget.monthlyRows.find((r) => r.periodMonth === viewScope)?.closingCash ??
          cashBudget.closingCash;

    const projectedNetProfit = selectedMonthlyStatement
      ? selectedMonthlyStatement.pnl.netProfit
      : statements.annualPnL.netProfit;

    const eBikeRevTotal = revRecords
      .filter((r) => activeMonthSet.has(r.period_month))
      .reduce((a, r) => a + r.bike_revenue, 0);
    const subRevTotal = revRecords
      .filter((r) => activeMonthSet.has(r.period_month))
      .reduce((a, r) => a + r.subscription_revenue + r.adjustments, 0);

    // Build 12-month chart series
    const monthlySeries = fyMonths.map((m) => {
      const mLabel = formatMonthLabel(m).split(" ")[0];
      const stmt = statements.monthlyStatements.find((s) => s.periodMonth === m);
      const cb = cashBudget.monthlyRows.find((r) => r.periodMonth === m);

      // Count active subscribers in month m
      const activeInMonth = snapshot.contracts.filter((c) => {
        if (c.status === "draft") return false;
        const startM = c.start_date.slice(0, 7);
        const endM = c.end_date.slice(0, 7);
        if (m < startM || m > endM) return false;
        if (c.status === "cancelled" && c.cancelled_at && m >= c.cancelled_at.slice(0, 7)) {
          return false;
        }
        return true;
      }).length;

      const totalExpenses = stmt
        ? Number(
            (
              stmt.pnl.variableCosts +
              stmt.pnl.fixedOperatingExpenses +
              stmt.pnl.depreciation +
              stmt.pnl.financeCosts
            ).toFixed(2)
          )
        : 0;

      return {
        month: m,
        label: mLabel,
        revenue: stmt?.pnl.totalRevenue ?? 0,
        expenses: totalExpenses,
        bikeRevenue: stmt?.pnl.eBikeRevenue ?? 0,
        subscriptionRevenue:
          (stmt?.pnl.subscriptionRevenue ?? 0) + (stmt?.pnl.settlementAdjustments ?? 0),
        deferredRevenue: stmt?.balanceSheet.liabilities.contractLiabilities ?? 0,
        cashReceipts: cb?.receipts.totalReceipts ?? 0,
        cashPayments: cb?.payments.totalPayments ?? 0,
        closingCash: cb?.closingCash ?? 0,
        activeSubscribers: activeInMonth,
        bepTarget: bep.breakEvenSubscribers ?? 0,
      };
    });

    const distributionData = [
      { name: "E-Bike Hardware (Point-in-Time)", value: Number(eBikeRevTotal.toFixed(2)) },
      { name: "Subscription Service (Over Time)", value: Number(subRevTotal.toFixed(2)) },
    ];

    return {
      totalCustomers,
      activeSubscribers,
      cancelledSubscribers,
      totalContractValue,
      revenueRecognised,
      deferredRevenue,
      monthlyContribution: bep.totalContribution,
      contributionPerSub: bep.contributionPerSubscriber,
      bepSubscribers: bep.breakEvenSubscribers,
      currentCashBalance,
      projectedNetProfit,
      monthlySeries,
      distributionData,
    };
  }, [snapshot, financialYear, fyMonths, viewScope]);

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-[#101827]">
              Financial Overview — {financialYear}
            </h2>
            {snapshot.business_settings.demo_mode && (
              <Badge variant="info">Simulated Demo Dataset</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            Live metrics derived from database contracts, Ind AS 115 revenue schedules, marginal
            costing, and cash ledger entries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[#64748B]">Period Filter:</span>
          <SelectInput
            aria-label="Dashboard Period Filter"
            value={viewScope}
            onChange={(e) => setViewScope(e.target.value)}
            className="w-48"
          >
            <option value="annual">Full Year ({financialYear})</option>
            {fyMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </SelectInput>
        </div>
      </div>

      {/* 10 KPI Cards */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-5">
        <KpiCard
          title="Total Customers"
          value={String(analytics.totalCustomers)}
          subtitle="Registered accounts"
          icon={Users}
          accent="navy"
          href="/customers"
        />
        <KpiCard
          title="Active Subscribers"
          value={String(analytics.activeSubscribers)}
          subtitle="Ongoing EV plans"
          icon={UserCheck}
          accent="emerald"
          href="/contracts"
        />
        <KpiCard
          title="Cancelled Subscribers"
          value={String(analytics.cancelledSubscribers)}
          subtitle="Terminated with settlement"
          icon={UserX}
          accent="red"
          href="/contracts"
        />
        <KpiCard
          title="Total Contract Value"
          value={formatINRCompact(analytics.totalContractValue)}
          subtitle="Booked transaction price"
          icon={FileSpreadsheet}
          accent="sky"
          href="/contracts"
        />
        <KpiCard
          title="Revenue Recognised"
          value={formatINRCompact(analytics.revenueRecognised)}
          subtitle={viewScope === "annual" ? "Ind AS 115 FY total" : formatMonthLabel(viewScope)}
          icon={TrendingUp}
          accent="emerald"
          href="/revenue"
        />
        <KpiCard
          title="Deferred Revenue"
          value={formatINRCompact(analytics.deferredRevenue)}
          subtitle="Closing contract liability"
          icon={Clock}
          accent="amber"
          href="/revenue"
        />
        <KpiCard
          title="Monthly Contribution"
          value={formatINRCompact(analytics.monthlyContribution)}
          subtitle={`${formatINR(analytics.contributionPerSub)} / subscriber`}
          icon={Calculator}
          accent="sky"
          href="/contribution"
        />
        <KpiCard
          title="Break-Even Subscribers"
          value={
            analytics.bepSubscribers !== null ? `${analytics.bepSubscribers} subs` : "N/A"
          }
          subtitle={
            analytics.bepSubscribers !== null
              ? analytics.activeSubscribers >= analytics.bepSubscribers
                ? "Above break-even"
                : `${analytics.bepSubscribers - analytics.activeSubscribers} more needed`
              : "Check contribution"
          }
          icon={Scale}
          accent="navy"
          href="/break-even"
        />
        <KpiCard
          title="Current Cash Balance"
          value={formatINRCompact(analytics.currentCashBalance)}
          subtitle={viewScope === "annual" ? "FY Closing cash" : "Month closing cash"}
          icon={Wallet}
          accent="emerald"
          href="/cash-budget"
        />
        <KpiCard
          title="Projected Net Profit"
          value={formatINRCompact(analytics.projectedNetProfit)}
          subtitle="After depr., interest & tax"
          icon={BadgeIndianRupee}
          accent={analytics.projectedNetProfit >= 0 ? "emerald" : "red"}
          href="/statements"
        />
      </div>

      {/* Note distinguishing BEP vs Consolidated */}
      <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-slate-700">
        <Info className="h-4 w-4 text-[#0EA5E9] shrink-0 mt-0.5" />
        <div>
          <strong>Accounting Clarity:</strong> Cash collected from customers is tracked separately
          from Ind AS 115 recognised revenue (unearned cash sits in{" "}
          <strong>Deferred Revenue</strong>). Recurring subscription Break-Even (BEP) isolates
          monthly subscription economics from one-time E-bike hardware delivery margins.
        </div>
      </div>

      {/* 6 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Monthly Revenue vs Expenses */}
        <Card>
          <CardHeader>
            <CardTitle>1. Monthly Revenue vs Expenses</CardTitle>
            <CardDescription>
              Recognised Ind AS 115 revenue compared against operating, variable & depreciation costs
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="revenue" name="Recognised Revenue" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Total Expenses" fill={CHART_COLORS.navy} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Chart 2: Subscriber Growth */}
        <Card>
          <CardHeader>
            <CardTitle>2. Active Subscriber Trajectory</CardTitle>
            <CardDescription>
              Month-wise active EV subscribers after onboarding, completions, and cancellations
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} allowDecimals={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="activeSubscribers"
                  name="Active Subscribers"
                  stroke={CHART_COLORS.sky}
                  fill="#0EA5E9"
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Chart 3: Revenue Recognition Trend */}
        <Card>
          <CardHeader>
            <CardTitle>3. Revenue Recognition & Deferred Revenue Trend</CardTitle>
            <CardDescription>
              Point-in-time E-bike revenue, over-time subscription revenue, and closing liability
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={analytics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="bikeRevenue"
                  stackId="rev"
                  name="E-Bike Revenue"
                  fill={CHART_COLORS.navy}
                />
                <Bar
                  dataKey="subscriptionRevenue"
                  stackId="rev"
                  name="Subscription Revenue"
                  fill={CHART_COLORS.emerald}
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="deferredRevenue"
                  name="Deferred Revenue (Liability)"
                  stroke={CHART_COLORS.amber}
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Chart 4: Monthly Cash Flow */}
        <Card>
          <CardHeader>
            <CardTitle>4. Monthly Cash Flow & Closing Cash</CardTitle>
            <CardDescription>
              Actual cash inflows vs outflows and cumulative closing cash balance
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={analytics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="cashReceipts" name="Cash Receipts" fill={CHART_COLORS.sky} radius={[4, 4, 0, 0]} />
                <Bar dataKey="cashPayments" name="Cash Payments" fill={CHART_COLORS.red} radius={[4, 4, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="closingCash"
                  name="Closing Cash Balance"
                  stroke={CHART_COLORS.navy}
                  strokeWidth={2.5}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Chart 5: Actual Subscribers vs Break-Even Subscribers */}
        <Card>
          <CardHeader>
            <CardTitle>5. Actual Subscribers vs Break-Even Point (BEP)</CardTitle>
            <CardDescription>
              Active subscriber count compared against recurring monthly break-even threshold
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} allowDecimals={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="activeSubscribers"
                  name="Actual Active Subscribers"
                  stroke={CHART_COLORS.emerald}
                  strokeWidth={2.5}
                />
                {analytics.bepSubscribers !== null && (
                  <ReferenceLine
                    y={analytics.bepSubscribers}
                    stroke={CHART_COLORS.red}
                    strokeDasharray="5 5"
                    label={{
                      value: `BEP (${analytics.bepSubscribers})`,
                      fill: CHART_COLORS.red,
                      fontSize: 11,
                      position: "insideTopRight",
                    }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Chart 6: Revenue Distribution E-Bike vs Subscription */}
        <Card>
          <CardHeader>
            <CardTitle>6. Ind AS 115 Revenue Mix (E-Bike vs Subscription)</CardTitle>
            <CardDescription>
              Split of recognised revenue between hardware delivery and recurring mobility service
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72 flex flex-col sm:flex-row items-center justify-center gap-4">
            <div className="h-56 w-full sm:w-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.distributionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    <Cell fill={CHART_COLORS.navy} />
                    <Cell fill={CHART_COLORS.emerald} />
                  </Pie>
                  <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-3 text-xs min-w-[200px]">
              {analytics.distributionData.map((d, i) => {
                const total =
                  analytics.distributionData[0].value + analytics.distributionData[1].value;
                const pct = total > 0 ? ((d.value / total) * 100).toFixed(1) : "0.0";
                return (
                  <div
                    key={d.name}
                    className="rounded-lg border border-[#E2E8F0] p-3 bg-slate-50/70"
                  >
                    <div className="flex items-center gap-2 font-medium text-[#172033]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: i === 0 ? CHART_COLORS.navy : CHART_COLORS.emerald,
                        }}
                      />
                      <span>{d.name}</span>
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#101827] tabular-nums">
                      {formatINR(d.value)} ({pct}%)
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
