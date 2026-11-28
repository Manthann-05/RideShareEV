"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  Eye,
  Layers,
  Bike,
  Repeat,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import type { CashTransaction, Contract, Customer } from "@/types/accounting";
import { useAppContext } from "@/components/layout/app-context";
import {
  allocateTransactionPrice,
  generateContractRevenueSchedule,
} from "@/lib/calculations/revenue";
import {
  formatINR,
  formatMonthLabel,
  getFinancialYearMonths,
} from "@/lib/utils/format";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { ExportActions } from "@/components/ui/export-actions";
import { KpiCard } from "@/components/ui/kpi-card";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Modal,
  ModalContent,
} from "@/components/ui/primitives";

export function RevenueClient({
  contracts,
  customers,
  cashTransactions,
}: {
  contracts: Contract[];
  customers: Customer[];
  cashTransactions: CashTransaction[];
}) {
  const { financialYear } = useAppContext();
  const fyMonths = useMemo(() => getFinancialYearMonths(financialYear), [financialYear]);
  const [explainOpen, setExplainOpen] = useState(false);
  const [detailContract, setDetailContract] = useState<Contract | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");

  const customerMap = useMemo(() => {
    const map = new Map<string, Customer>();
    for (const c of customers) map.set(c.id, c);
    return map;
  }, [customers]);

  const contractSummaries = useMemo(() => {
    return contracts
      .filter((c) => c.status !== "draft")
      .map((c) => {
        const alloc = allocateTransactionPrice(
          c.transaction_price,
          c.bike_ssp,
          c.subscription_ssp
        );
        const sched = generateContractRevenueSchedule(c, cashTransactions);
        const fyRows = sched.filter((r) => fyMonths.includes(r.periodMonth));
        const bikeRev = fyRows.reduce((a, r) => a + r.bikeRevenue, 0);
        const subRev = fyRows.reduce((a, r) => a + r.subscriptionRevenue, 0);
        const adjRev = fyRows.reduce((a, r) => a + r.adjustments, 0);
        const totalRecognised = bikeRev + subRev + adjRev;
        const closingLiability =
          fyRows.length > 0 ? fyRows[fyRows.length - 1].closingContractLiability : 0;

        return {
          contract: c,
          customerName: customerMap.get(c.customer_id)?.full_name ?? "Customer",
          alloc,
          sched,
          bikeRev,
          subRev,
          adjRev,
          totalRecognised,
          closingLiability,
        };
      });
  }, [contracts, cashTransactions, fyMonths, customerMap]);

  // Aggregate Monthly Schedule across all contracts
  const monthlySchedule = useMemo(() => {
    const rows = fyMonths.map((month) => {
      let cashReceived = 0;
      let bikeRevenue = 0;
      let subscriptionRevenue = 0;
      let adjustments = 0;
      let refundsPaid = 0;
      let closingLiability = 0;

      for (const item of contractSummaries) {
        const row = item.sched.find((r) => r.periodMonth === month);
        if (row) {
          cashReceived += row.cashReceived;
          bikeRevenue += row.bikeRevenue;
          subscriptionRevenue += row.subscriptionRevenue;
          adjustments += row.adjustments;
          refundsPaid += row.refundsPaid;
          closingLiability += row.closingContractLiability;
        }
      }

      return {
        month,
        label: formatMonthLabel(month),
        shortLabel: formatMonthLabel(month).split(" ")[0],
        openingDeferred: 0,
        cashReceived,
        bikeRevenue,
        subscriptionRevenue,
        adjustments,
        refundsPaid,
        totalRecognised: bikeRevenue + subscriptionRevenue + adjustments,
        closingLiability,
      };
    });

    return rows.map((row, index) => ({
      ...row,
      openingDeferred: index === 0 ? 0 : rows[index - 1].closingLiability,
    }));
  }, [fyMonths, contractSummaries]);

  const totals = useMemo(() => {
    const totalTransactionPrice = contractSummaries.reduce(
      (a, c) => a + c.alloc.transactionPrice,
      0
    );
    const totalBikeAlloc = contractSummaries.reduce((a, c) => a + c.alloc.bikeAllocation, 0);
    const totalSubAlloc = contractSummaries.reduce(
      (a, c) => a + c.alloc.subscriptionAllocation,
      0
    );
    const totalBikeRecognised = monthlySchedule.reduce((a, m) => a + m.bikeRevenue, 0);
    const totalSubRecognised = monthlySchedule.reduce(
      (a, m) => a + m.subscriptionRevenue + m.adjustments,
      0
    );
    const totalRecognised = totalBikeRecognised + totalSubRecognised;
    const endingDeferred =
      monthlySchedule.length > 0
        ? monthlySchedule[monthlySchedule.length - 1].closingLiability
        : 0;
    const totalCashCollected = monthlySchedule.reduce((a, m) => a + m.cashReceived, 0);

    return {
      totalTransactionPrice,
      totalBikeAlloc,
      totalSubAlloc,
      totalBikeRecognised,
      totalSubRecognised,
      totalRecognised,
      endingDeferred,
      totalCashCollected,
    };
  }, [contractSummaries, monthlySchedule]);

  const filteredContracts = useMemo(() => {
    return contractSummaries.filter(
      (item) => statusFilter === "all" || item.contract.status === statusFilter
    );
  }, [contractSummaries, statusFilter]);

  const revenueScheduleReport = {
    title: "Revenue Recognition Schedule",
    financialPeriod: financialYear,
    headers: [
      "Month",
      "E-Bike Revenue",
      "Subscription Revenue",
      "Adjustments",
      "Total Recognised",
      "Closing Liability",
    ],
    rows: monthlySchedule.map((row) => [
      row.label,
      formatINR(row.bikeRevenue),
      formatINR(row.subscriptionRevenue),
      formatINR(row.adjustments),
      formatINR(row.totalRecognised),
      formatINR(row.closingLiability),
    ]),
    totalsRow: [
      "FY TOTAL",
      formatINR(monthlySchedule.reduce((total, row) => total + row.bikeRevenue, 0)),
      formatINR(monthlySchedule.reduce((total, row) => total + row.subscriptionRevenue, 0)),
      formatINR(monthlySchedule.reduce((total, row) => total + row.adjustments, 0)),
      formatINR(monthlySchedule.reduce((total, row) => total + row.totalRecognised, 0)),
      formatINR(monthlySchedule.at(-1)?.closingLiability ?? 0),
    ],
    filenameBase: "RideShareEV-Revenue-Schedule",
  };
  const deferredRevenueReport = {
    title: "Deferred Revenue by Contract",
    financialPeriod: financialYear,
    headers: ["Contract", "Customer", "Cash Collected", "Recognised Revenue", "Closing Deferred Revenue"],
    rows: contractSummaries.map((summary) => {
      const recognised = summary.sched.reduce((total, row) => total + row.totalRecognisedRevenue, 0);
      const deferred = summary.sched.at(-1)?.closingContractLiability ?? 0;
      return [
        summary.contract.contract_code,
        summary.customerName,
        formatINR(summary.contract.amount_received),
        formatINR(recognised),
        formatINR(deferred),
      ];
    }),
    filenameBase: "RideShareEV-Deferred-Revenue",
  };

  const columns: ColumnDef<(typeof contractSummaries)[number]>[] = [
    {
      key: "code",
      header: "Contract",
      sortValue: (r) => r.contract.contract_code,
      render: (r) => (
        <Link
          href={`/contracts/${r.contract.id}`}
          className="font-mono text-xs font-semibold text-[#0EA5E9] hover:underline"
        >
          {r.contract.contract_code}
        </Link>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      sortValue: (r) => r.customerName,
      render: (r) => (
        <div>
          <div className="font-medium text-[#172033]">{r.customerName}</div>
          <div className="text-[11px] text-[#64748B]">{r.contract.bike_model}</div>
        </div>
      ),
    },
    {
      key: "tp",
      header: "Transaction Price",
      align: "right",
      sortValue: (r) => r.alloc.transactionPrice,
      render: (r) => <span>{formatINR(r.alloc.transactionPrice)}</span>,
    },
    {
      key: "bikeAlloc",
      header: "Bike Alloc.",
      align: "right",
      sortValue: (r) => r.alloc.bikeAllocation,
      render: (r) => <span>{formatINR(r.alloc.bikeAllocation)}</span>,
    },
    {
      key: "subAlloc",
      header: "Sub Alloc.",
      align: "right",
      sortValue: (r) => r.alloc.subscriptionAllocation,
      render: (r) => <span>{formatINR(r.alloc.subscriptionAllocation)}</span>,
    },
    {
      key: "recognised",
      header: "Recognised (FY)",
      align: "right",
      sortValue: (r) => r.totalRecognised,
      render: (r) => (
        <span className="font-semibold text-[#16A34A]">{formatINR(r.totalRecognised)}</span>
      ),
    },
    {
      key: "deferred",
      header: "Deferred Ending",
      align: "right",
      sortValue: (r) => r.closingLiability,
      render: (r) => <span className="font-medium">{formatINR(r.closingLiability)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Badge
          variant={
            r.contract.status === "active"
              ? "success"
              : r.contract.status === "cancelled"
              ? "danger"
              : "info"
          }
        >
          {r.contract.status}
        </Badge>
      ),
    },
    {
      key: "calc",
      header: "Breakdown",
      align: "right",
      render: (r) => (
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => {
            e.stopPropagation();
            setDetailContract(r.contract);
          }}
        >
          <Eye className="h-3.5 w-3.5" />
          Details
        </Button>
      ),
    },
  ];

  const selectedDetail = detailContract
    ? contractSummaries.find((s) => s.contract.id === detailContract.id) ?? null
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#101827]">
            Ind AS 115 Revenue Recognition — {financialYear}
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            5-step revenue model separating Electric Bike delivery (Point in Time) from Mobility
            Subscription (Over Time) and tracking Contract Liabilities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportActions reports={[revenueScheduleReport, deferredRevenueReport]} />
          <Button variant="primary" size="md" onClick={() => setExplainOpen(true)}>
            <BookOpen className="h-4 w-4 text-[#16A34A]" />
            Understand Ind AS 115
          </Button>
        </div>
      </div>

      {/* Allocation Summary Cards */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <KpiCard
          title="Booked Contract Consideration"
          value={formatINR(totals.totalTransactionPrice)}
          subtitle={`Cash collected in FY: ${formatINR(totals.totalCashCollected)}`}
          icon={Layers}
          accent="navy"
        />
        <KpiCard
          title="Allocated to E-Bike PO"
          value={formatINR(totals.totalBikeAlloc)}
          subtitle={`Recognised in FY: ${formatINR(totals.totalBikeRecognised)}`}
          icon={Bike}
          accent="sky"
        />
        <KpiCard
          title="Allocated to Subscription PO"
          value={formatINR(totals.totalSubAlloc)}
          subtitle={`Recognised in FY: ${formatINR(totals.totalSubRecognised)}`}
          icon={Repeat}
          accent="emerald"
        />
        <KpiCard
          title="Closing Deferred Revenue"
          value={formatINR(totals.endingDeferred)}
          subtitle="Unearned contract liability"
          icon={Calculator}
          accent="amber"
        />
      </div>

      {/* Performance Obligation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Performance Obligation 1: Electric Bike Hardware</CardTitle>
              <Badge variant="info">Point in Time</Badge>
            </div>
            <CardDescription>
              Control transfers upon physical delivery to customer (`delivery_date`).
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Distinct Criterion:</span>
              <span className="font-medium">Customer can benefit on its own + separately identifiable</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Allocated Transaction Price:</span>
              <span className="font-semibold tabular-nums">{formatINR(totals.totalBikeAlloc)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Recognised Revenue ({financialYear}):</span>
              <span className="font-bold text-[#101827] tabular-nums">
                {formatINR(totals.totalBikeRecognised)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Performance Obligation 2: Subscription Service</CardTitle>
              <Badge variant="success">Over Time</Badge>
            </div>
            <CardDescription>
              Recognised evenly over service duration (halts immediately on cancellation).
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Measure of Progress:</span>
              <span className="font-medium">Time-elapsed straight-line (Monthly)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Allocated Transaction Price:</span>
              <span className="font-semibold tabular-nums">{formatINR(totals.totalSubAlloc)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Recognised Revenue ({financialYear}):</span>
              <span className="font-bold text-[#16A34A] tabular-nums">
                {formatINR(totals.totalSubRecognised)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts: Monthly Revenue & Deferred Revenue Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Recognised Revenue Breakdown</CardTitle>
            <CardDescription>
              E-bike point-in-time recognition vs monthly subscription service recognition
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySchedule}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="bikeRevenue" stackId="a" name="E-Bike Revenue" fill="#101827" />
                <Bar
                  dataKey="subscriptionRevenue"
                  stackId="a"
                  name="Subscription Revenue"
                  fill="#16A34A"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Deferred Revenue (Contract Liability) Balance</CardTitle>
            <CardDescription>
              Unearned customer cash held as a liability until service obligations are satisfied
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySchedule}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="closingLiability"
                  name="Closing Contract Liability"
                  stroke="#0EA5E9"
                  fill="#0EA5E9"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Consolidated Monthly Revenue Schedule Table */}
      <Card>
        <CardHeader>
          <CardTitle>Consolidated Monthly Revenue Recognition Schedule ({financialYear})</CardTitle>
          <CardDescription>
            Cash collected is distinct from recognised revenue; unearned advances remain in Closing
            Contract Liability.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b text-[11px] uppercase text-[#64748B]">
                <tr>
                  <th className="px-3 py-2.5">Month</th>
                  <th className="px-3 py-2.5 text-right">Opening Deferred</th>
                  <th className="px-3 py-2.5 text-right">Cash Received</th>
                  <th className="px-3 py-2.5 text-right">E-Bike Rev</th>
                  <th className="px-3 py-2.5 text-right">Sub Rev</th>
                  <th className="px-3 py-2.5 text-right">Adjustments</th>
                  <th className="px-3 py-2.5 text-right">Refunds</th>
                  <th className="px-3 py-2.5 text-right">Total Recognised</th>
                  <th className="px-3 py-2.5 text-right">Closing Liability</th>
                </tr>
              </thead>
              <tbody className="divide-y tabular-nums">
                {monthlySchedule.map((row) => (
                  <tr key={row.month} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-medium">{row.label}</td>
                    <td className="px-3 py-2.5 text-right">{formatINR(row.openingDeferred)}</td>
                    <td className="px-3 py-2.5 text-right text-[#0EA5E9]">
                      {formatINR(row.cashReceived)}
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatINR(row.bikeRevenue)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {formatINR(row.subscriptionRevenue)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-amber-700">
                      {formatINR(row.adjustments)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-red-600">
                      {formatINR(row.refundsPaid)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#16A34A]">
                      {formatINR(row.totalRecognised)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">
                      {formatINR(row.closingLiability)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Contract-wise Revenue Table */}
      <Card>
        <CardHeader>
          <CardTitle>Contract-Wise Ind AS 115 Allocation & Recognition</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            data={filteredContracts}
            columns={columns}
            rowKey={(r) => r.contract.id}
            searchPlaceholder="Search contract ID or customer..."
            searchFilter={(r, q) =>
              r.contract.contract_code.toLowerCase().includes(q) ||
              r.customerName.toLowerCase().includes(q)
            }
            filterOptions={[
              { label: "All Contracts", value: "all" },
              { label: "Active", value: "active" },
              { label: "Completed", value: "completed" },
              { label: "Cancelled", value: "cancelled" },
            ]}
            filterValue={statusFilter}
            onFilterChange={setStatusFilter}
          />
        </CardContent>
      </Card>

      {/* "Understand Ind AS 115" Plain-Language Modal */}
      <Modal open={explainOpen} onOpenChange={setExplainOpen}>
        <ModalContent
          title="Understand Ind AS 115 — Revenue from Bundled EV Contracts"
          description="A simple, non-technical walkthrough of how RideShareEV recognises revenue."
          className="max-w-2xl"
        >
          <div className="space-y-4 text-xs leading-relaxed text-[#172033]">
            <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3">
              <strong>Core Principle:</strong> Cash received from a customer is <em>not</em>{" "}
              immediately revenue. Under Ind AS 115, revenue is recognised only as RideShareEV
              satisfies each promise (Performance Obligation) made to the rider.
            </div>

            <div className="space-y-2.5">
              <div className="rounded-lg border p-3">
                <div className="font-semibold text-[#101827]">
                  Step 1: Identify Performance Obligations (2 Distinct Promises)
                </div>
                <p className="text-[#64748B] mt-0.5">
                  1) Delivering the physical Electric Bike. 2) Providing ongoing mobility
                  subscription, battery swapping & maintenance over the contract term.
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="font-semibold text-[#101827]">
                  Step 2 & 3: Allocate Transaction Price via Relative SSP
                </div>
                <p className="text-[#64748B] mt-0.5">
                  Formula: <code>Allocated Price = Transaction Price × (Individual SSP ÷ Total SSP)</code>
                </p>
                <div className="mt-2 rounded bg-slate-50 p-2 font-mono text-[11px]">
                  Example: Bundle Price = ₹36,000 | Bike SSP = ₹30,000 | Sub SSP = ₹12,000 (Total SSP = ₹42,000)
                  <br />• E-Bike = ₹36,000 × (30,000 ÷ 42,000) = <strong>₹25,714.29</strong>
                  <br />• Subscription = ₹36,000 × (12,000 ÷ 42,000) = <strong>₹10,285.71</strong> (₹857.14/month)
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="font-semibold text-[#101827]">
                  Step 4 & 5: Recognise Revenue & Track Contract Liability
                </div>
                <p className="text-[#64748B] mt-0.5">
                  • <strong>E-Bike (₹25,714.29):</strong> Recognised upfront when bike control
                  transfers on delivery.
                  <br />• <strong>Subscription (₹10,285.71):</strong> Recognised evenly month by
                  month. Any unrecognised cash advance stays in{" "}
                  <strong>Contract Liability (Deferred Revenue)</strong> on the Balance Sheet.
                  <br />• <strong>Cancellation:</strong> Future monthly recognition stops
                  immediately, and unearned cash is either refunded or settled per contract terms.
                </p>
              </div>
            </div>
          </div>
        </ModalContent>
      </Modal>

      {/* Detailed Calculation Modal for Single Contract */}
      <Modal
        open={Boolean(selectedDetail)}
        onOpenChange={(open) => !open && setDetailContract(null)}
      >
        <ModalContent
          title={
            selectedDetail
              ? `Calculation Breakdown — ${selectedDetail.contract.contract_code}`
              : ""
          }
          description={
            selectedDetail
              ? `${selectedDetail.customerName} · ${selectedDetail.contract.bike_model}`
              : ""
          }
          className="max-w-2xl"
        >
          {selectedDetail && (
            <div className="space-y-4 text-xs">
              <div className="rounded-lg border bg-slate-50 p-3 space-y-1 tabular-nums">
                <div className="flex items-center gap-1.5 font-semibold text-[#101827]">
                  <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                  Relative SSP Allocation Proof
                </div>
                <div>
                  Total SSP = {formatINR(selectedDetail.alloc.bikeSsp)} +{" "}
                  {formatINR(selectedDetail.alloc.subscriptionSsp)} ={" "}
                  <strong>{formatINR(selectedDetail.alloc.totalSsp)}</strong>
                </div>
                <div>
                  E-Bike Allocation ({selectedDetail.alloc.bikeRatioPct}%) ={" "}
                  <strong>{formatINR(selectedDetail.alloc.bikeAllocation)}</strong>
                </div>
                <div>
                  Subscription Allocation ({selectedDetail.alloc.subscriptionRatioPct}%) ={" "}
                  <strong>{formatINR(selectedDetail.alloc.subscriptionAllocation)}</strong>
                </div>
                <div>
                  Validation Check: {formatINR(selectedDetail.alloc.bikeAllocation)} +{" "}
                  {formatINR(selectedDetail.alloc.subscriptionAllocation)} ={" "}
                  <strong className="text-[#16A34A]">
                    {formatINR(selectedDetail.alloc.totalAllocated)}
                  </strong>{" "}
                  (Matches Transaction Price)
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-lg border">
                <table className="w-full text-left tabular-nums">
                  <thead className="bg-slate-50 border-b text-[10px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2">Month</th>
                      <th className="px-3 py-2 text-right">Bike Rev</th>
                      <th className="px-3 py-2 text-right">Sub Rev</th>
                      <th className="px-3 py-2 text-right">Adj.</th>
                      <th className="px-3 py-2 text-right">Closing Liability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {selectedDetail.sched.map((row) => (
                      <tr key={row.periodMonth}>
                        <td className="px-3 py-1.5">{formatMonthLabel(row.periodMonth)}</td>
                        <td className="px-3 py-1.5 text-right">{formatINR(row.bikeRevenue)}</td>
                        <td className="px-3 py-1.5 text-right">
                          {formatINR(row.subscriptionRevenue)}
                        </td>
                        <td className="px-3 py-1.5 text-right">{formatINR(row.adjustments)}</td>
                        <td className="px-3 py-1.5 text-right font-medium">
                          {formatINR(row.closingContractLiability)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
