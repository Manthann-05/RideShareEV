"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  PlusCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Edit3,
  Trash2,
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from "recharts";
import { toast } from "sonner";
import type { CashTransaction, Customer, Contract } from "@/types/accounting";
import { cashTransactionSchema } from "@/lib/validation/schemas";
import { buildCashBudget } from "@/lib/calculations/cash-budget";
import {
  createCashTransactionAction,
  deleteCashTransactionAction,
  updateCashTransactionAction,
} from "@/actions/financial-actions";
import { useAppContext } from "@/components/layout/app-context";
import {
  formatIndianDate,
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
  Input,
  Label,
  Modal,
  ModalContent,
  SelectInput,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/primitives";

type CashFormValues = z.input<typeof cashTransactionSchema>;

export function CashBudgetClient({
  transactions,
  customers,
  contracts,
  openingCash,
  minThreshold,
}: {
  transactions: CashTransaction[];
  customers: Customer[];
  contracts: Contract[];
  openingCash: number;
  minThreshold: number;
}) {
  const router = useRouter();
  const { financialYear } = useAppContext();
  const fyMonths = useMemo(() => getFinancialYearMonths(financialYear), [financialYear]);

  const [typeFilter, setTypeFilter] = useState("all");
  const [selectedMonth, setSelectedMonth] = useState(fyMonths[0]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<CashTransaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<CashTransaction | null>(null);
  const [isPending, startTransition] = useTransition();

  const budget = useMemo(
    () => buildCashBudget(openingCash, transactions, fyMonths, minThreshold),
    [openingCash, transactions, fyMonths, minThreshold]
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<CashFormValues>({
    resolver: zodResolver(cashTransactionSchema),
    defaultValues: {
      description: "",
      transaction_type: "receipt",
      category: "subscription_collection",
      amount: 1500,
      transaction_date: "2026-11-28",
      customer_id: "",
      contract_id: "",
    },
  });

  const watchedType = watch("transaction_type");

  const openAdd = () => {
    reset({
      description: "",
      transaction_type: "receipt",
      category: "subscription_collection",
      amount: 1500,
      transaction_date: "2026-11-28",
      customer_id: "",
      contract_id: "",
    });
    setEditingTx(null);
    setModalOpen(true);
  };

  const openEdit = (tx: CashTransaction) => {
    reset({
      description: tx.description,
      transaction_type: tx.transaction_type,
      category: tx.category,
      amount: tx.amount,
      transaction_date: tx.transaction_date,
      customer_id: tx.customer_id ?? "",
      contract_id: tx.contract_id ?? "",
    });
    setEditingTx(tx);
    setModalOpen(true);
  };

  const onSubmit = (values: CashFormValues) => {
    startTransition(async () => {
      try {
        const res = editingTx
          ? await updateCashTransactionAction(editingTx.id, values)
          : await createCashTransactionAction(values);
        if (!res.ok) {
          toast.error(res.error || "Failed to save transaction");
          return;
        }
        toast.success(editingTx ? "Cash transaction updated" : "Cash transaction recorded");
        setModalOpen(false);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Error saving transaction");
      }
    });
  };

  const confirmDelete = () => {
    if (!deletingTx) return;
    startTransition(async () => {
      try {
        const res = await deleteCashTransactionAction(deletingTx.id);
        if (!res.ok) {
          toast.error(res.error || "Failed to delete");
          return;
        }
        toast.success("Transaction deleted and cash budget recalculated");
        setDeletingTx(null);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Error deleting");
      }
    });
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (!fyMonths.includes(t.transaction_date.slice(0, 7))) return false;
      if (typeFilter === "all") return true;
      return t.transaction_type === typeFilter;
    });
  }, [transactions, fyMonths, typeFilter]);

  const selectedMonthRow =
    budget.monthlyRows.find((r) => r.periodMonth === selectedMonth) ?? budget.monthlyRows[0];

  const chartData = budget.monthlyRows.map((r) => ({
    label: formatMonthLabel(r.periodMonth).split(" ")[0],
    receipts: r.receipts.totalReceipts,
    payments: r.payments.totalPayments,
    closingCash: r.closingCash,
  }));

  const columns: ColumnDef<CashTransaction>[] = [
    {
      key: "transaction_date",
      header: "Date",
      sortValue: (r) => r.transaction_date,
      render: (r) => <span className="whitespace-nowrap">{formatIndianDate(r.transaction_date)}</span>,
    },
    {
      key: "description",
      header: "Description",
      sortValue: (r) => r.description,
      render: (r) => <span className="font-medium text-[#172033]">{r.description}</span>,
    },
    {
      key: "category",
      header: "Category",
      sortValue: (r) => r.category,
      render: (r) => (
        <Badge variant="neutral">{r.category.replace(/_/g, " ")}</Badge>
      ),
    },
    {
      key: "transaction_type",
      header: "Type",
      render: (r) => (
        <Badge variant={r.transaction_type === "receipt" ? "success" : "danger"}>
          {r.transaction_type}
        </Badge>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      sortValue: (r) => r.amount,
      render: (r) => (
        <span
          className={`font-semibold ${
            r.transaction_type === "receipt" ? "text-[#16A34A]" : "text-red-600"
          }`}
        >
          {r.transaction_type === "receipt" ? "+" : "−"}
          {formatINR(r.amount)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => openEdit(r)} title="Edit">
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setDeletingTx(r)}
            title="Delete"
            className="text-red-600 hover:bg-red-50 hover:text-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const cashBudgetReport = {
    title: "Monthly Cash Budget",
    financialPeriod: financialYear,
    headers: ["Month", "Opening Cash", "Receipts", "Payments", "Net Cash Flow", "Closing Cash"],
    rows: budget.monthlyRows.map((row) => [
      formatMonthLabel(row.periodMonth),
      formatINR(row.openingCash),
      formatINR(row.receipts.totalReceipts),
      formatINR(row.payments.totalPayments),
      formatINR(row.netCashFlow),
      formatINR(row.closingCash),
    ]),
    totalsRow: [
      "ANNUAL",
      formatINR(budget.openingCash),
      formatINR(budget.totalReceipts),
      formatINR(budget.totalPayments),
      formatINR(budget.netCashFlow),
      formatINR(budget.closingCash),
    ],
    formulaNotes: ["Closing Cash = Opening Cash + Total Receipts − Total Payments"],
    filenameBase: `RideShareEV-Cash-Budget-${financialYear.replace(/\s+/g, "-")}`,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#101827]">
            Cash Budget & Liquidity Management — {financialYear}
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Formula: Closing Cash = Opening Cash + Total Receipts − Total Payments. Separate from
            Ind AS 115 revenue recognition.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportActions reports={[cashBudgetReport]} />
          <Button variant="emerald" size="md" onClick={openAdd}>
            <PlusCircle className="h-4 w-4" />
            Add Cash Transaction
          </Button>
        </div>
      </div>

      {/* Shortage Alert Banner */}
      {budget.shortageMonths.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Cash Shortage Alert:</strong> Closing cash falls below your minimum reserve
            threshold ({formatINR(minThreshold)}) in{" "}
            <strong>{budget.shortageMonths.map(formatMonthLabel).join(", ")}</strong>. Review
            capex or collection timing.
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <KpiCard
          title="Opening Cash (Apr)"
          value={formatINR(budget.openingCash)}
          icon={Wallet}
          accent="navy"
        />
        <KpiCard
          title="Total Annual Receipts"
          value={formatINR(budget.totalReceipts)}
          icon={ArrowDownLeft}
          accent="emerald"
        />
        <KpiCard
          title="Total Annual Payments"
          value={formatINR(budget.totalPayments)}
          icon={ArrowUpRight}
          accent="red"
        />
        <KpiCard
          title="Closing Cash (Mar)"
          value={formatINR(budget.closingCash)}
          subtitle={`Min monthly cash: ${formatINR(budget.minimumClosingCash)}`}
          accent={budget.closingCash >= minThreshold ? "sky" : "amber"}
        />
      </div>

      {/* Cash Balance Trend Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Monthly Cash Flow & Closing Balance Trend</CardTitle>
          <CardDescription>
            Monthly cash inflows, outflows, and rolling cash position vs minimum reserve threshold
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748B" }} />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748B" }}
                tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
              />
              <Tooltip formatter={(v) => formatINR(Number(v ?? 0))} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="receipts" name="Total Receipts" fill="#16A34A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="payments" name="Total Payments" fill="#DC2626" radius={[4, 4, 0, 0]} />
              <Line
                type="monotone"
                dataKey="closingCash"
                name="Closing Cash Balance"
                stroke="#101827"
                strokeWidth={2.5}
              />
              <ReferenceLine
                y={minThreshold}
                stroke="#D97706"
                strokeDasharray="4 4"
                label={{ value: "Min Reserve", fill: "#D97706", fontSize: 10 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Budget Statement Tabs: Annual Schedule vs Monthly Statement */}
      <Tabs defaultValue="annual" className="space-y-4">
        <TabsList>
          <TabsTrigger value="annual">12-Month Annual Cash Budget</TabsTrigger>
          <TabsTrigger value="monthly">Single Month Statement</TabsTrigger>
          <TabsTrigger value="ledger">Cash Transaction Ledger ({filteredTransactions.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="annual">
          <Card>
            <CardHeader>
              <CardTitle>Annual Cash Budget Schedule ({financialYear})</CardTitle>
              <CardDescription>
                Every month&apos;s opening balance equals the prior month&apos;s closing balance.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-slate-50 border-b text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-3 py-2.5">Month</th>
                      <th className="px-3 py-2.5 text-right">Opening Cash</th>
                      <th className="px-3 py-2.5 text-right">Receipts</th>
                      <th className="px-3 py-2.5 text-right">Payments</th>
                      <th className="px-3 py-2.5 text-right">Net Cash Flow</th>
                      <th className="px-3 py-2.5 text-right">Closing Cash</th>
                      <th className="px-3 py-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {budget.monthlyRows.map((row) => (
                      <tr key={row.periodMonth} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-medium">
                          {formatMonthLabel(row.periodMonth)}
                        </td>
                        <td className="px-3 py-2.5 text-right">{formatINR(row.openingCash)}</td>
                        <td className="px-3 py-2.5 text-right text-[#16A34A]">
                          +{formatINR(row.receipts.totalReceipts)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-red-600">
                          −{formatINR(row.payments.totalPayments)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-medium ${
                            row.netCashFlow >= 0 ? "text-[#16A34A]" : "text-red-600"
                          }`}
                        >
                          {formatINR(row.netCashFlow)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold">
                          {formatINR(row.closingCash)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {row.isNegativeCash ? (
                            <Badge variant="danger">Deficit</Badge>
                          ) : row.isShortageAlert ? (
                            <Badge variant="warning">Low Cash</Badge>
                          ) : (
                            <Badge variant="success">Healthy</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monthly">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Detailed Monthly Cash Budget Statement</CardTitle>
                <CardDescription>Line-item receipts and disbursements</CardDescription>
              </div>
              <SelectInput
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-44"
              >
                {fyMonths.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </SelectInput>
            </CardHeader>
            <CardContent className="text-xs tabular-nums space-y-2 max-w-2xl">
              {selectedMonthRow && (
                <>
                  <div className="flex justify-between py-1.5 border-b font-semibold">
                    <span>Opening Cash Balance</span>
                    <span>{formatINR(selectedMonthRow.openingCash)}</span>
                  </div>
                  <div className="pt-2 font-semibold text-[#16A34A]">Add: Cash Receipts</div>
                  <div className="flex justify-between pl-4 py-1">
                    <span>Customer Advance Collections</span>
                    <span>{formatINR(selectedMonthRow.receipts.customerAdvance)}</span>
                  </div>
                  <div className="flex justify-between pl-4 py-1">
                    <span>Subscription Collections</span>
                    <span>{formatINR(selectedMonthRow.receipts.subscriptionCollection)}</span>
                  </div>
                  <div className="flex justify-between pl-4 py-1 border-b">
                    <span>Other Receipts</span>
                    <span>{formatINR(selectedMonthRow.receipts.otherReceipt)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b font-semibold">
                    <span>Total Cash Available</span>
                    <span>
                      {formatINR(
                        selectedMonthRow.openingCash + selectedMonthRow.receipts.totalReceipts
                      )}
                    </span>
                  </div>

                  <div className="pt-2 font-semibold text-red-600">Less: Cash Payments</div>
                  <div className="flex justify-between pl-4 py-1">
                    <span>Operating & Procurement Expenses</span>
                    <span>{formatINR(selectedMonthRow.payments.operatingExpense)}</span>
                  </div>
                  <div className="flex justify-between pl-4 py-1">
                    <span>Salaries & Payroll</span>
                    <span>{formatINR(selectedMonthRow.payments.salaries)}</span>
                  </div>
                  <div className="flex justify-between pl-4 py-1">
                    <span>Battery & Fleet Maintenance</span>
                    <span>{formatINR(selectedMonthRow.payments.maintenance)}</span>
                  </div>
                  <div className="flex justify-between pl-4 py-1">
                    <span>Marketing</span>
                    <span>{formatINR(selectedMonthRow.payments.marketing)}</span>
                  </div>
                  <div className="flex justify-between pl-4 py-1">
                    <span>Equipment Purchases (Capex)</span>
                    <span>{formatINR(selectedMonthRow.payments.equipmentPurchase)}</span>
                  </div>
                  <div className="flex justify-between pl-4 py-1">
                    <span>Customer Refunds</span>
                    <span>{formatINR(selectedMonthRow.payments.refund)}</span>
                  </div>
                  <div className="flex justify-between pl-4 py-1 border-b">
                    <span>Loan Repayments & Other</span>
                    <span>
                      {formatINR(
                        selectedMonthRow.payments.loanRepayment +
                          selectedMonthRow.payments.otherPayment
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 font-bold text-sm text-[#101827]">
                    <span>Closing Cash Balance</span>
                    <span>{formatINR(selectedMonthRow.closingCash)}</span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          <Card>
            <CardHeader>
              <CardTitle>Cash Transactions</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={filteredTransactions}
                columns={columns}
                rowKey={(r) => r.id}
                searchPlaceholder="Search description or category..."
                searchFilter={(r, q) =>
                  r.description.toLowerCase().includes(q) ||
                  r.category.toLowerCase().includes(q)
                }
                filterOptions={[
                  { label: "All Types", value: "all" },
                  { label: "Receipts Only", value: "receipt" },
                  { label: "Payments Only", value: "payment" },
                ]}
                filterValue={typeFilter}
                onFilterChange={setTypeFilter}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add/Edit Cash Transaction Modal */}
      <Modal open={modalOpen} onOpenChange={setModalOpen}>
        <ModalContent
          title={editingTx ? "Edit Cash Transaction" : "Add Cash Transaction"}
          description="Updates monthly cash budget and Balance Sheet Cash & Bank immediately."
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="description">Description *</Label>
              <Input
                id="description"
                placeholder="e.g. Monthly Hub Rent Payment"
                {...register("description")}
              />
              {errors.description && (
                <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="transaction_type">Transaction Type</Label>
                <SelectInput id="transaction_type" {...register("transaction_type")}>
                  <option value="receipt">Cash Receipt (+)</option>
                  <option value="payment">Cash Payment (−)</option>
                </SelectInput>
              </div>
              <div>
                <Label htmlFor="category">Category</Label>
                <SelectInput id="category" {...register("category")}>
                  {watchedType === "receipt" ? (
                    <>
                      <option value="customer_advance">Customer Advance</option>
                      <option value="subscription_collection">Subscription Collection</option>
                      <option value="other_receipt">Other Receipt</option>
                    </>
                  ) : (
                    <>
                      <option value="operating_expense">Operating Expense</option>
                      <option value="salaries">Salaries</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="marketing">Marketing</option>
                      <option value="equipment_purchase">Equipment Purchase (Capex)</option>
                      <option value="refund">Customer Refund</option>
                      <option value="loan_repayment">Loan Repayment</option>
                      <option value="other_payment">Other Payment</option>
                    </>
                  )}
                </SelectInput>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="amount">Amount (₹) *</Label>
                <Input id="amount" type="number" step="0.01" {...register("amount")} />
                {errors.amount && (
                  <p className="mt-1 text-xs text-red-600">{errors.amount.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="transaction_date">Date *</Label>
                <Input id="transaction_date" type="date" {...register("transaction_date")} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="customer_id">Link Customer (Optional)</Label>
                <SelectInput id="customer_id" {...register("customer_id")}>
                  <option value="">None</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.customer_code} — {c.full_name}
                    </option>
                  ))}
                </SelectInput>
              </div>
              <div>
                <Label htmlFor="contract_id">Link Contract (Optional)</Label>
                <SelectInput id="contract_id" {...register("contract_id")}>
                  <option value="">None</option>
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.contract_code} ({c.bike_model})
                    </option>
                  ))}
                </SelectInput>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Saving..." : editingTx ? "Update Transaction" : "Save Transaction"}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deletingTx)}
        onOpenChange={(open) => !open && setDeletingTx(null)}
      >
        <ModalContent title="Confirm Delete Transaction">
          <p className="text-xs text-[#64748B] mb-4">
            Are you sure you want to delete{" "}
            <strong className="text-[#172033]">{deletingTx?.description}</strong> (
            {formatINR(deletingTx?.amount ?? 0)})? This will update all cash budgets and Balance
            Sheet cash balances.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeletingTx(null)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={isPending} onClick={confirmDelete}>
              {isPending ? "Deleting..." : "Delete Transaction"}
            </Button>
          </div>
        </ModalContent>
      </Modal>
    </div>
  );
}
