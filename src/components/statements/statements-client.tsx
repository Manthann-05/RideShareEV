"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Info,
} from "lucide-react";
import type { DatabaseSnapshot } from "@/types/accounting";
import { useAppContext } from "@/components/layout/app-context";
import {
  formatINR,
  formatMonthLabel,
  getFinancialYearMonths,
} from "@/lib/utils/format";
import { buildRevenueRecordsForContracts } from "@/lib/calculations/revenue";
import { generateFinancialStatements } from "@/lib/calculations/financial-statements";
import {
  downloadReportExcel,
  downloadReportPDF,
  formatPdfINR,
} from "@/lib/utils/exports";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SelectInput,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/primitives";

export function StatementsClient({ snapshot }: { snapshot: DatabaseSnapshot }) {
  const { financialYear } = useAppContext();
  const fyMonths = useMemo(() => getFinancialYearMonths(financialYear), [financialYear]);
  const [periodA, setPeriodA] = useState(fyMonths[0]);
  const [periodB, setPeriodB] = useState(fyMonths[fyMonths.length - 1]);

  const bundle = useMemo(() => {
    const revRecords =
      snapshot.revenue_records.length > 0
        ? snapshot.revenue_records
        : buildRevenueRecordsForContracts(snapshot.contracts, snapshot.cash_transactions);

    return generateFinancialStatements({
      contracts: snapshot.contracts,
      revenueRecords: revRecords,
      expenses: snapshot.expenses,
      cashTransactions: snapshot.cash_transactions,
      settings: { ...snapshot.business_settings, financial_year: financialYear },
      periodMonths: fyMonths,
    });
  }, [snapshot, financialYear, fyMonths]);

  const stmtA =
    bundle.monthlyStatements.find((m) => m.periodMonth === periodA) ??
    bundle.monthlyStatements[0];
  const stmtB =
    bundle.monthlyStatements.find((m) => m.periodMonth === periodB) ??
    bundle.monthlyStatements[bundle.monthlyStatements.length - 1];

  const handleExportPnL = async (format: "pdf" | "xlsx") => {
    const p = bundle.annualPnL;
    const fmt = format === "pdf" ? formatPdfINR : formatINR;
    const payload = {
      title: `Projected Statement of Profit & Loss (${financialYear})`,
      subtitle: "Derived from Ind AS 115 Revenue Schedules, Cost Ledger & Depreciation",
      financialPeriod: financialYear,
      headers: ["Line Item", "Amount"],
      rows: [
        ["E-Bike Hardware Revenue (Point in Time)", fmt(p.eBikeRevenue)],
        ["Subscription Service Revenue (Over Time)", fmt(p.subscriptionRevenue)],
        ["Settlement / Forfeiture Adjustments", fmt(p.settlementAdjustments)],
        ["Total Revenue", fmt(p.totalRevenue)],
        ["Less: Variable Costs (Bike COGS & Maintenance)", fmt(-p.variableCosts)],
        ["Contribution Margin", fmt(p.contribution)],
        ["Less: Fixed Operating Expenses", fmt(-p.fixedOperatingExpenses)],
        ["Less: Depreciation", fmt(-p.depreciation)],
        ["Less: Finance Costs", fmt(-p.financeCosts)],
        ["Profit Before Tax (PBT)", fmt(p.profitBeforeTax)],
        ["Less: Tax Expense", fmt(-p.taxExpense)],
      ],
      totalsRow: ["Net Profit / (Loss)", fmt(p.netProfit)],
      formulaNotes: bundle.assumptions,
      filenameBase: `RideShareEV-Projected-PnL-${financialYear.replace(/\s+/g, "-")}`,
    };
    if (format === "pdf") downloadReportPDF(payload);
    else await downloadReportExcel(payload);
  };

  const handleExportBS = async (format: "pdf" | "xlsx") => {
    const b = bundle.annualBalanceSheet;
    const fmt = format === "pdf" ? formatPdfINR : formatINR;
    const payload = {
      title: `Projected Balance Sheet (As at end of ${financialYear})`,
      subtitle: "Double-entry reconciled from opening balances and transaction ledgers",
      financialPeriod: financialYear,
      headers: ["Section", "Line Item", "Amount"],
      rows: [
        ["Assets", "Property, Plant & Equipment (Gross)", fmt(b.assets.propertyPlantEquipmentGross)],
        ["Assets", "Less: Accumulated Depreciation", fmt(-b.assets.accumulatedDepreciation)],
        ["Assets", "Property, Plant & Equipment (Net)", fmt(b.assets.propertyPlantEquipmentNet)],
        ["Assets", "Cash & Bank Balances", fmt(b.assets.cashAndBank)],
        ["Assets", "Trade Receivables (Contract Assets)", fmt(b.assets.tradeReceivables)],
        ["Assets", "Other Current Assets", fmt(b.assets.otherCurrentAssets)],
        ["Assets", "Total Assets", fmt(b.assets.totalAssets)],
        ["Equity", "Share Capital", fmt(b.equity.shareCapital)],
        ["Equity", "Retained Earnings", fmt(b.equity.retainedEarnings)],
        ["Equity", "Total Equity", fmt(b.equity.totalEquity)],
        ["Liabilities", "Contract Liabilities (Deferred Revenue)", fmt(b.liabilities.contractLiabilities)],
        ["Liabilities", "Trade Payables", fmt(b.liabilities.tradePayables)],
        ["Liabilities", "Term Loans", fmt(b.liabilities.loans)],
        ["Liabilities", "Other Liabilities (Tax & Finance Prov.)", fmt(b.liabilities.otherLiabilities)],
        ["Liabilities", "Total Liabilities", fmt(b.liabilities.totalLiabilities)],
      ],
      totalsRow: ["Check", "Total Equity + Liabilities", fmt(b.totalEquityAndLiabilities)],
      formulaNotes: bundle.assumptions,
      filenameBase: `RideShareEV-Projected-BalanceSheet-${financialYear.replace(/\s+/g, "-")}`,
    };
    if (format === "pdf") downloadReportPDF(payload);
    else await downloadReportExcel(payload);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#101827]">
            Projected Financial Statements — {financialYear}
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Generated naturally from opening ledger balances, Ind AS 115 schedules, expenses, and
            cash transactions without forced balancing plugs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => handleExportPnL("pdf")}>
            <Download className="h-3.5 w-3.5" />
            P&L PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportPnL("xlsx")}>
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" />
            P&L Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportBS("pdf")}>
            <Download className="h-3.5 w-3.5" />
            Balance Sheet PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleExportBS("xlsx")}>
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" />
            Balance Sheet Excel
          </Button>
        </div>
      </div>

      {/* Balance Check Banner */}
      <div
        className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs ${
          bundle.annualBalanceSheet.isBalanced
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
            : "border-red-200 bg-red-50 text-red-800"
        }`}
      >
        <div className="flex items-center gap-2">
          {bundle.annualBalanceSheet.isBalanced ? (
            <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-red-600" />
          )}
          <span>
            <strong>Accounting Equation Check:</strong> Total Assets (
            {formatINR(bundle.annualBalanceSheet.assets.totalAssets)}) = Total Equity + Liabilities (
            {formatINR(bundle.annualBalanceSheet.totalEquityAndLiabilities)}) · Variance:{" "}
            <strong>{formatINR(bundle.annualBalanceSheet.balanceDifference)}</strong>
          </span>
        </div>
        <Badge variant={bundle.annualBalanceSheet.isBalanced ? "success" : "danger"}>
          {bundle.annualBalanceSheet.isBalanced ? "Reconciled" : "Imbalance"}
        </Badge>
      </div>

      <Tabs defaultValue="annual" className="space-y-4">
        <TabsList>
          <TabsTrigger value="annual">Annual Statements ({financialYear})</TabsTrigger>
          <TabsTrigger value="comparison">Monthly Comparison</TabsTrigger>
          <TabsTrigger value="reconciliation">Calculation Breakdown & Assumptions</TabsTrigger>
        </TabsList>

        <TabsContent value="annual" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Annual P&L */}
          <Card>
            <CardHeader>
              <CardTitle>Projected Statement of Profit & Loss</CardTitle>
              <CardDescription>For the period {financialYear}</CardDescription>
            </CardHeader>
            <CardContent className="text-xs tabular-nums space-y-1.5">
              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">E-Bike Revenue (Point in Time)</span>
                <span>{formatINR(bundle.annualPnL.eBikeRevenue)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">Subscription Revenue (Over Time)</span>
                <span>{formatINR(bundle.annualPnL.subscriptionRevenue)}</span>
              </div>
              <div className="flex justify-between py-1 border-b">
                <span className="text-[#64748B]">Cancellation Settlement Adjustments</span>
                <span>{formatINR(bundle.annualPnL.settlementAdjustments)}</span>
              </div>
              <div className="flex justify-between py-1.5 font-semibold text-[#101827] border-b">
                <span>Total Revenue</span>
                <span>{formatINR(bundle.annualPnL.totalRevenue)}</span>
              </div>
              <div className="flex justify-between py-1 border-b">
                <span className="text-[#64748B]">Less: Variable Costs</span>
                <span className="text-red-600">−{formatINR(bundle.annualPnL.variableCosts)}</span>
              </div>
              <div className="flex justify-between py-1.5 font-semibold text-[#0EA5E9] border-b">
                <span>Contribution</span>
                <span>{formatINR(bundle.annualPnL.contribution)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">Less: Fixed Operating Expenses</span>
                <span className="text-red-600">
                  −{formatINR(bundle.annualPnL.fixedOperatingExpenses)}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">Less: Depreciation</span>
                <span className="text-red-600">−{formatINR(bundle.annualPnL.depreciation)}</span>
              </div>
              <div className="flex justify-between py-1 border-b">
                <span className="text-[#64748B]">Less: Finance Costs</span>
                <span className="text-red-600">−{formatINR(bundle.annualPnL.financeCosts)}</span>
              </div>
              <div className="flex justify-between py-1.5 font-semibold border-b">
                <span>Profit Before Tax (PBT)</span>
                <span>{formatINR(bundle.annualPnL.profitBeforeTax)}</span>
              </div>
              <div className="flex justify-between py-1 border-b">
                <span className="text-[#64748B]">Less: Tax Expense</span>
                <span className="text-red-600">−{formatINR(bundle.annualPnL.taxExpense)}</span>
              </div>
              <div className="flex justify-between py-2.5 text-sm font-bold bg-slate-50 px-2 rounded-lg">
                <span>Net Profit / (Loss)</span>
                <span
                  className={
                    bundle.annualPnL.netProfit >= 0 ? "text-[#16A34A]" : "text-red-600"
                  }
                >
                  {formatINR(bundle.annualPnL.netProfit)}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Annual Balance Sheet */}
          <Card>
            <CardHeader>
              <CardTitle>Projected Balance Sheet</CardTitle>
              <CardDescription>As at closing of {financialYear}</CardDescription>
            </CardHeader>
            <CardContent className="text-xs tabular-nums space-y-2">
              <div className="font-semibold text-[#101827] uppercase tracking-wider text-[11px]">
                Assets
              </div>
              <div className="flex justify-between py-1 pl-2">
                <span className="text-[#64748B]">
                  Property, Plant & Equipment (Net of Depr.{" "}
                  {formatINR(bundle.annualBalanceSheet.assets.accumulatedDepreciation)})
                </span>
                <span>{formatINR(bundle.annualBalanceSheet.assets.propertyPlantEquipmentNet)}</span>
              </div>
              <div className="flex justify-between py-1 pl-2">
                <span className="text-[#64748B]">Cash and Bank</span>
                <span>{formatINR(bundle.annualBalanceSheet.assets.cashAndBank)}</span>
              </div>
              <div className="flex justify-between py-1 pl-2">
                <span className="text-[#64748B]">Trade Receivables (Unbilled / Contract Assets)</span>
                <span>{formatINR(bundle.annualBalanceSheet.assets.tradeReceivables)}</span>
              </div>
              <div className="flex justify-between py-1 pl-2 border-b">
                <span className="text-[#64748B]">Other Current Assets (Deposits & Prepaids)</span>
                <span>{formatINR(bundle.annualBalanceSheet.assets.otherCurrentAssets)}</span>
              </div>
              <div className="flex justify-between py-1.5 font-bold bg-slate-50 px-2 rounded">
                <span>Total Assets</span>
                <span>{formatINR(bundle.annualBalanceSheet.assets.totalAssets)}</span>
              </div>

              <div className="pt-2 font-semibold text-[#101827] uppercase tracking-wider text-[11px]">
                Equity
              </div>
              <div className="flex justify-between py-1 pl-2">
                <span className="text-[#64748B]">Share Capital</span>
                <span>{formatINR(bundle.annualBalanceSheet.equity.shareCapital)}</span>
              </div>
              <div className="flex justify-between py-1 pl-2 border-b">
                <span className="text-[#64748B]">Retained Earnings</span>
                <span>{formatINR(bundle.annualBalanceSheet.equity.retainedEarnings)}</span>
              </div>

              <div className="pt-2 font-semibold text-[#101827] uppercase tracking-wider text-[11px]">
                Liabilities
              </div>
              <div className="flex justify-between py-1 pl-2">
                <span className="text-[#64748B]">Contract Liabilities (Deferred Revenue)</span>
                <span>{formatINR(bundle.annualBalanceSheet.liabilities.contractLiabilities)}</span>
              </div>
              <div className="flex justify-between py-1 pl-2">
                <span className="text-[#64748B]">Trade Payables</span>
                <span>{formatINR(bundle.annualBalanceSheet.liabilities.tradePayables)}</span>
              </div>
              <div className="flex justify-between py-1 pl-2">
                <span className="text-[#64748B]">Loans</span>
                <span>{formatINR(bundle.annualBalanceSheet.liabilities.loans)}</span>
              </div>
              <div className="flex justify-between py-1 pl-2 border-b">
                <span className="text-[#64748B]">Other Liabilities (Tax & Interest Provisions)</span>
                <span>{formatINR(bundle.annualBalanceSheet.liabilities.otherLiabilities)}</span>
              </div>
              <div className="flex justify-between py-1.5 font-bold bg-emerald-50/70 px-2 rounded text-[#101827]">
                <span>Total Equity & Liabilities</span>
                <span>{formatINR(bundle.annualBalanceSheet.totalEquityAndLiabilities)}</span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="comparison">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle>Month-to-Month Financial Statement Comparison</CardTitle>
                <CardDescription>Compare P&L and Balance Sheet across any two months</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <SelectInput
                  value={periodA}
                  onChange={(e) => setPeriodA(e.target.value)}
                  className="w-36"
                >
                  {fyMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </SelectInput>
                <span className="text-xs text-[#64748B]">vs</span>
                <SelectInput
                  value={periodB}
                  onChange={(e) => setPeriodB(e.target.value)}
                  className="w-36"
                >
                  {fyMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </SelectInput>
              </div>
            </CardHeader>
            <CardContent>
              {stmtA && stmtB && (
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-xs text-left tabular-nums">
                    <thead className="bg-slate-50 border-b text-[11px] uppercase text-[#64748B]">
                      <tr>
                        <th className="px-4 py-2.5">Metric</th>
                        <th className="px-4 py-2.5 text-right">{formatMonthLabel(periodA)}</th>
                        <th className="px-4 py-2.5 text-right">{formatMonthLabel(periodB)}</th>
                        <th className="px-4 py-2.5 text-right">Variance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {[
                        {
                          label: "Total Revenue (P&L)",
                          a: stmtA.pnl.totalRevenue,
                          b: stmtB.pnl.totalRevenue,
                        },
                        {
                          label: "Contribution Margin (P&L)",
                          a: stmtA.pnl.contribution,
                          b: stmtB.pnl.contribution,
                        },
                        {
                          label: "Monthly Net Profit (P&L)",
                          a: stmtA.pnl.netProfit,
                          b: stmtB.pnl.netProfit,
                        },
                        {
                          label: "Cash & Bank (Balance Sheet)",
                          a: stmtA.balanceSheet.assets.cashAndBank,
                          b: stmtB.balanceSheet.assets.cashAndBank,
                        },
                        {
                          label: "Contract Liabilities (Deferred Rev)",
                          a: stmtA.balanceSheet.liabilities.contractLiabilities,
                          b: stmtB.balanceSheet.liabilities.contractLiabilities,
                        },
                        {
                          label: "Total Assets (Balance Sheet)",
                          a: stmtA.balanceSheet.assets.totalAssets,
                          b: stmtB.balanceSheet.assets.totalAssets,
                        },
                      ].map((row) => {
                        const diff = row.b - row.a;
                        return (
                          <tr key={row.label}>
                            <td className="px-4 py-2.5 font-medium">{row.label}</td>
                            <td className="px-4 py-2.5 text-right">{formatINR(row.a)}</td>
                            <td className="px-4 py-2.5 text-right">{formatINR(row.b)}</td>
                            <td
                              className={`px-4 py-2.5 text-right font-semibold ${
                                diff >= 0 ? "text-[#16A34A]" : "text-red-600"
                              }`}
                            >
                              {diff >= 0 ? "+" : ""}
                              {formatINR(diff)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reconciliation" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Double-Entry Reconciliation Proof</CardTitle>
              <CardDescription>
                Exact derivation of every closing Balance Sheet line from opening balances and
                transactions.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-slate-50 border-b text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5">Account</th>
                      <th className="px-4 py-2.5">Accounting Formula</th>
                      <th className="px-4 py-2.5 text-right">Computed Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {bundle.reconciliationBreakdown.map((item) => (
                      <tr key={item.item}>
                        <td className="px-4 py-2.5 font-medium">{item.item}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-[#64748B]">
                          {item.formula}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold">
                          {formatINR(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Disclosed Accounting Assumptions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#64748B]">
              {bundle.assumptions.map((a, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Info className="h-3.5 w-3.5 text-[#0EA5E9] shrink-0 mt-0.5" />
                  <span>{a}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
