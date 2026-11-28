"use client";

import React, { useMemo } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import type { DatabaseSnapshot } from "@/types/accounting";
import { useAppContext } from "@/components/layout/app-context";
import {
  formatIndianDate,
  formatINR,
  formatMonthLabel,
  getFinancialYearMonths,
} from "@/lib/utils/format";
import {
  allocateTransactionPrice,
  buildRevenueRecordsForContracts,
  generateContractRevenueSchedule,
} from "@/lib/calculations/revenue";
import { deriveRecurringDefaults } from "@/lib/calculations/contribution";
import { calculateBreakEven } from "@/lib/calculations/break-even";
import { buildCashBudget } from "@/lib/calculations/cash-budget";
import { generateFinancialStatements } from "@/lib/calculations/financial-statements";
import { runScenarioSimulation, SCENARIO_PRESETS } from "@/lib/calculations/scenarios";
import {
  downloadReportExcel,
  downloadReportPDF,
  formatPdfINR,
  type ExportTablePayload,
} from "@/lib/utils/exports";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Button,
} from "@/components/ui/primitives";

interface ReportDefinition {
  id: string;
  title: string;
  description: string;
  syllabusTag: string;
  build: (format: "pdf" | "xlsx") => ExportTablePayload;
}

export function ReportsClient({ snapshot }: { snapshot: DatabaseSnapshot }) {
  const { financialYear } = useAppContext();
  const fyMonths = useMemo(() => getFinancialYearMonths(financialYear), [financialYear]);

  const reports = useMemo<ReportDefinition[]>(() => {
    const revRecords =
      snapshot.revenue_records.length > 0
        ? snapshot.revenue_records
        : buildRevenueRecordsForContracts(snapshot.contracts, snapshot.cash_transactions);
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
    const custMap = new Map(snapshot.customers.map((c) => [c.id, c]));

    const fmtFn = (fmt: "pdf" | "xlsx") => (val: number) =>
      fmt === "pdf" ? formatPdfINR(val) : formatINR(val);

    return [
      {
        id: "customer-register",
        title: "Customer Register",
        description: "Complete directory of registered subscribers, contact details, and status.",
        syllabusTag: "CRM Ledger",
        build: () => ({
          title: "Customer Register",
          financialPeriod: financialYear,
          headers: ["Customer ID", "Full Name", "Email", "Phone", "Status", "Registered"],
          rows: snapshot.customers.map((c) => [
            c.customer_code,
            c.full_name,
            c.email,
            c.phone,
            c.status.toUpperCase(),
            formatIndianDate(c.created_at),
          ]),
          totalsRow: [`Total Customers: ${snapshot.customers.length}`, "", "", "", "", ""],
          filenameBase: "RideShareEV-Customer-Register",
        }),
      },
      {
        id: "contract-register",
        title: "Contract Register",
        description: "All bundled EV contracts with transaction price, collections, and statuses.",
        syllabusTag: "Ind AS 115",
        build: (format) => {
          const f = fmtFn(format);
          const totalTp = snapshot.contracts.reduce((a, c) => a + c.transaction_price, 0);
          const totalPaid = snapshot.contracts.reduce((a, c) => a + c.amount_received, 0);
          return {
            title: "Contract Register",
            financialPeriod: financialYear,
            headers: ["Contract ID", "Customer", "Model", "Term", "Transaction Price", "Collected", "Status"],
            rows: snapshot.contracts.map((c) => [
              c.contract_code,
              custMap.get(c.customer_id)?.full_name ?? "Customer",
              c.bike_model,
              `${c.duration_months}m`,
              f(c.transaction_price),
              f(c.amount_received),
              c.status.toUpperCase(),
            ]),
            totalsRow: ["TOTAL", "", "", "", f(totalTp), f(totalPaid), ""],
            filenameBase: "RideShareEV-Contract-Register",
          };
        },
      },
      {
        id: "ind-as-115-allocation",
        title: "Ind AS 115 Allocation Report",
        description: "Relative Standalone Selling Price (SSP) allocation between E-bike and Subscription.",
        syllabusTag: "M1 · Ind AS 115",
        build: (format) => {
          const f = fmtFn(format);
          let sumTp = 0;
          let sumBike = 0;
          let sumSub = 0;
          const rows = snapshot.contracts.map((c) => {
            const a = allocateTransactionPrice(c.transaction_price, c.bike_ssp, c.subscription_ssp);
            sumTp += a.transactionPrice;
            sumBike += a.bikeAllocation;
            sumSub += a.subscriptionAllocation;
            return [
              c.contract_code,
              f(a.transactionPrice),
              f(a.bikeSsp),
              f(a.subscriptionSsp),
              f(a.bikeAllocation),
              f(a.subscriptionAllocation),
            ];
          });
          return {
            title: "Ind AS 115 Transaction Price Allocation Report",
            financialPeriod: financialYear,
            headers: ["Contract", "Tx Price", "Bike SSP", "Sub SSP", "Bike Alloc.", "Sub Alloc."],
            rows,
            totalsRow: ["TOTAL", f(sumTp), "", "", f(sumBike), f(sumSub)],
            formulaNotes: [
              "Allocated Price = Transaction Price x (Individual SSP / Total SSP)",
            ],
            filenameBase: "RideShareEV-IndAS115-Allocation",
          };
        },
      },
      {
        id: "revenue-schedule",
        title: "Revenue Recognition Schedule",
        description: "Month-by-month E-bike and Subscription revenue recognised across the financial year.",
        syllabusTag: "M1 · Ind AS 115",
        build: (format) => {
          const f = fmtFn(format);
          const schedByMonth = fyMonths.map((m) => {
            const rows = revRecords.filter((r) => r.period_month === m);
            const bike = rows.reduce((a, r) => a + r.bike_revenue, 0);
            const sub = rows.reduce((a, r) => a + r.subscription_revenue, 0);
            const adj = rows.reduce((a, r) => a + r.adjustments, 0);
            const closing = rows.reduce((a, r) => a + r.closing_contract_liability, 0);
            return { m, bike, sub, adj, total: bike + sub + adj, closing };
          });
          return {
            title: "Monthly Revenue Recognition Schedule",
            financialPeriod: financialYear,
            headers: ["Month", "E-Bike Rev", "Subscription Rev", "Adjustments", "Total Recognised", "Closing Liability"],
            rows: schedByMonth.map((r) => [
              formatMonthLabel(r.m),
              f(r.bike),
              f(r.sub),
              f(r.adj),
              f(r.total),
              f(r.closing),
            ]),
            totalsRow: [
              "FY TOTAL",
              f(schedByMonth.reduce((a, r) => a + r.bike, 0)),
              f(schedByMonth.reduce((a, r) => a + r.sub, 0)),
              f(schedByMonth.reduce((a, r) => a + r.adj, 0)),
              f(schedByMonth.reduce((a, r) => a + r.total, 0)),
              f(schedByMonth[schedByMonth.length - 1]?.closing ?? 0),
            ],
            filenameBase: "RideShareEV-Revenue-Schedule",
          };
        },
      },
      {
        id: "deferred-revenue",
        title: "Deferred Revenue Report",
        description: "Contract-wise unearned consideration and closing contract liability balances.",
        syllabusTag: "M1 · Liability",
        build: (format) => {
          const f = fmtFn(format);
          let sumCollected = 0;
          let sumRecognised = 0;
          let sumDeferred = 0;
          const rows = snapshot.contracts.map((c) => {
            const sched = generateContractRevenueSchedule(c, snapshot.cash_transactions);
            const rec = sched.reduce((a, r) => a + r.totalRecognisedRevenue, 0);
            const def = sched.length > 0 ? sched[sched.length - 1].closingContractLiability : 0;
            sumCollected += c.amount_received;
            sumRecognised += rec;
            sumDeferred += def;
            return [c.contract_code, custMap.get(c.customer_id)?.full_name ?? "—", f(c.amount_received), f(rec), f(def)];
          });
          return {
            title: "Deferred Revenue (Contract Liability) Report",
            financialPeriod: financialYear,
            headers: ["Contract", "Customer", "Cash Collected", "Recognised Rev", "Closing Deferred Rev"],
            rows,
            totalsRow: ["TOTAL", "", f(sumCollected), f(sumRecognised), f(sumDeferred)],
            filenameBase: "RideShareEV-Deferred-Revenue",
          };
        },
      },
      {
        id: "contribution-statement",
        title: "Contribution Statement",
        description: "Marginal costing statement showing unit contribution, P/V ratio, and fixed cost recovery.",
        syllabusTag: "M2 · Costing",
        build: (format) => {
          const f = fmtFn(format);
          return {
            title: "Monthly Subscription Contribution Statement",
            financialPeriod: financialYear,
            headers: ["Component", "Per Subscriber", "Monthly Total"],
            rows: [
              [`Active Subscribers`, `${bep.activeSubscribers}`, `${bep.activeSubscribers}`],
              [`Subscription Selling Price (S)`, f(bep.sellingPricePerMonth), f(bep.totalRevenue)],
              [`Less: Variable Cost (V)`, f(bep.variableCostPerSubscriber), f(bep.totalVariableCost)],
              [`Contribution (C = S - V)`, f(bep.contributionPerSubscriber), f(bep.totalContribution)],
              [`P/V Ratio`, `${bep.pvRatioPct}%`, `${bep.pvRatioPct}%`],
              [`Less: Fixed Monthly Expenses`, "—", f(bep.fixedMonthlyExpenses)],
            ],
            totalsRow: ["Operating Profit", "—", f(bep.operatingProfit)],
            formulaNotes: ["C = S - V; P/V Ratio = (C / S) x 100"],
            filenameBase: "RideShareEV-Contribution-Statement",
          };
        },
      },
      {
        id: "break-even-report",
        title: "Break-Even Report",
        description: "CVP break-even subscriber count, BEP revenue, and Margin of Safety analysis.",
        syllabusTag: "M2 · CVP",
        build: (format) => {
          const f = fmtFn(format);
          return {
            title: "Break-Even & Margin of Safety Report",
            financialPeriod: financialYear,
            headers: ["Metric", "Value", "Formula / Notes"],
            rows: [
              ["Fixed Monthly Expenses", f(bep.fixedMonthlyExpenses), "Monthly recurring fixed costs"],
              ["Contribution per Subscriber", f(bep.contributionPerSubscriber), "Selling Price - Variable Cost"],
              ["Break-Even Subscribers", String(bep.breakEvenSubscribers ?? "N/A"), "ceil(Fixed Cost / Contribution)"],
              ["Break-Even Revenue", bep.breakEvenRevenue !== null ? f(bep.breakEvenRevenue) : "N/A", "Fixed Cost / P/V Ratio"],
              ["Actual Active Subscribers", String(bep.activeSubscribers), "Current active base"],
              ["Margin of Safety (Units)", String(bep.marginOfSafetySubscribers ?? "N/A"), "Actual Subs - BEP Subs"],
              ["Target Profit Subscribers", String(bep.targetProfitSubscribers ?? "N/A"), `Target Profit = ${f(bep.targetProfit)}`],
            ],
            filenameBase: "RideShareEV-Break-Even-Report",
          };
        },
      },
      {
        id: "cash-budget",
        title: "Monthly Cash Budget",
        description: "12-month opening cash, receipts, payments, and rolling closing cash balances.",
        syllabusTag: "M4 · Cash",
        build: (format) => {
          const f = fmtFn(format);
          return {
            title: "Monthly Cash Budget",
            financialPeriod: financialYear,
            headers: ["Month", "Opening Cash", "Total Receipts", "Total Payments", "Net Flow", "Closing Cash"],
            rows: cashBudget.monthlyRows.map((r) => [
              formatMonthLabel(r.periodMonth),
              f(r.openingCash),
              f(r.receipts.totalReceipts),
              f(r.payments.totalPayments),
              f(r.netCashFlow),
              f(r.closingCash),
            ]),
            totalsRow: [
              "ANNUAL",
              f(cashBudget.openingCash),
              f(cashBudget.totalReceipts),
              f(cashBudget.totalPayments),
              f(cashBudget.netCashFlow),
              f(cashBudget.closingCash),
            ],
            formulaNotes: ["Closing Cash = Opening Cash + Total Receipts - Total Payments"],
            filenameBase: "RideShareEV-Monthly-Cash-Budget",
          };
        },
      },
      {
        id: "projected-pnl",
        title: "Projected Profit & Loss",
        description: "Annual Statement of Profit & Loss including Ind AS 115 revenue, costs, and tax.",
        syllabusTag: "M5 · P&L",
        build: (format) => {
          const f = fmtFn(format);
          const p = statements.annualPnL;
          return {
            title: "Projected Statement of Profit & Loss",
            financialPeriod: financialYear,
            headers: ["Line Item", "Amount"],
            rows: [
              ["E-Bike Revenue", f(p.eBikeRevenue)],
              ["Subscription Revenue", f(p.subscriptionRevenue)],
              ["Settlement Adjustments", f(p.settlementAdjustments)],
              ["Total Revenue", f(p.totalRevenue)],
              ["Variable Costs", f(-p.variableCosts)],
              ["Contribution", f(p.contribution)],
              ["Fixed Operating Expenses", f(-p.fixedOperatingExpenses)],
              ["Depreciation", f(-p.depreciation)],
              ["Finance Costs", f(-p.financeCosts)],
              ["Profit Before Tax", f(p.profitBeforeTax)],
              ["Tax Expense", f(-p.taxExpense)],
            ],
            totalsRow: ["Net Profit", f(p.netProfit)],
            filenameBase: "RideShareEV-Projected-PnL",
          };
        },
      },
      {
        id: "projected-balance-sheet",
        title: "Projected Balance Sheet",
        description: "Statement of Financial Position reconciling Assets = Equity + Liabilities.",
        syllabusTag: "M5 · Balance Sheet",
        build: (format) => {
          const f = fmtFn(format);
          const b = statements.annualBalanceSheet;
          return {
            title: "Projected Balance Sheet",
            financialPeriod: financialYear,
            headers: ["Category", "Account", "Amount"],
            rows: [
              ["Assets", "Net PPE", f(b.assets.propertyPlantEquipmentNet)],
              ["Assets", "Cash & Bank", f(b.assets.cashAndBank)],
              ["Assets", "Trade Receivables", f(b.assets.tradeReceivables)],
              ["Assets", "Other Current Assets", f(b.assets.otherCurrentAssets)],
              ["Assets", "Total Assets", f(b.assets.totalAssets)],
              ["Equity", "Share Capital", f(b.equity.shareCapital)],
              ["Equity", "Retained Earnings", f(b.equity.retainedEarnings)],
              ["Liabilities", "Contract Liabilities (Deferred Rev.)", f(b.liabilities.contractLiabilities)],
              ["Liabilities", "Trade Payables", f(b.liabilities.tradePayables)],
              ["Liabilities", "Loans", f(b.liabilities.loans)],
              ["Liabilities", "Other Liabilities", f(b.liabilities.otherLiabilities)],
            ],
            totalsRow: ["Check", "Total Equity + Liabilities", f(b.totalEquityAndLiabilities)],
            filenameBase: "RideShareEV-Projected-Balance-Sheet",
          };
        },
      },
      {
        id: "scenario-comparison",
        title: "Scenario Comparison Report",
        description: "Side-by-side comparison of Optimistic, Base, and Pessimistic financial projections.",
        syllabusTag: "M4+M5 · Scenarios",
        build: (format) => {
          const f = fmtFn(format);
          const opt = runScenarioSimulation(snapshot, SCENARIO_PRESETS.optimistic, fyMonths);
          const base = opt.base;
          const pess = runScenarioSimulation(snapshot, SCENARIO_PRESETS.pessimistic, fyMonths);
          return {
            title: "Scenario Comparison Report (Optimistic vs Base vs Pessimistic)",
            financialPeriod: financialYear,
            headers: ["Metric", "Optimistic (+30% / +10%)", "Base Case", "Pessimistic (-20% / -10%)"],
            rows: [
              ["Active Subscribers", String(opt.simulated.activeSubscribers), String(base.activeSubscribers), String(pess.simulated.activeSubscribers)],
              ["Total Revenue", f(opt.simulated.totalRevenue), f(base.totalRevenue), f(pess.simulated.totalRevenue)],
              ["Deferred Revenue", f(opt.simulated.deferredRevenueEnding), f(base.deferredRevenueEnding), f(pess.simulated.deferredRevenueEnding)],
              ["Break-Even Subscribers", String(opt.simulated.bepSubscribers ?? "N/A"), String(base.bepSubscribers ?? "N/A"), String(pess.simulated.bepSubscribers ?? "N/A")],
              ["Ending Cash Balance", f(opt.simulated.endingCashBalance), f(base.endingCashBalance), f(pess.simulated.endingCashBalance)],
              ["Net Profit", f(opt.simulated.netProfit), f(base.netProfit), f(pess.simulated.netProfit)],
            ],
            filenameBase: "RideShareEV-Scenario-Comparison",
          };
        },
      },
    ];
  }, [snapshot, financialYear, fyMonths]);

  const handleDownload = (rep: ReportDefinition, format: "pdf" | "xlsx") => {
    try {
      const payload = rep.build(format);
      if (format === "pdf") {
        downloadReportPDF(payload);
      } else {
        downloadReportExcel(payload);
      }
      toast.success(`Downloaded ${rep.title} (${format.toUpperCase()})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#101827]">
          Reports & Export Centre — {financialYear}
        </h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Download presentation-ready PDF and Excel (.xlsx) financial schedules with RideShareEV
          branding, totals, and accounting formula notes.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {reports.map((rep) => (
          <Card key={rep.id} className="flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#0EA5E9]" />
                  {rep.title}
                </CardTitle>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-[#64748B]">
                  {rep.syllabusTag}
                </span>
              </div>
              <CardDescription>{rep.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-2 pt-3">
              <Button
                variant="primary"
                size="sm"
                className="flex-1"
                onClick={() => handleDownload(rep, "pdf")}
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => handleDownload(rep, "xlsx")}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" />
                Excel
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
