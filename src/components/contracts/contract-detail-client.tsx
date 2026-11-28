"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Truck,
  CreditCard,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import type { CashTransaction, Contract, Customer, RefundPolicy } from "@/types/accounting";
import {
  allocateTransactionPrice,
  calculateCancellationSettlement,
  generateContractRevenueSchedule,
} from "@/lib/calculations/revenue";
import {
  cancelContractAction,
  recordBikeDeliveryAndActivateAction,
  recordContractPaymentAction,
} from "@/actions/financial-actions";
import { formatIndianDate, formatINR, formatMonthLabel } from "@/lib/utils/format";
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

export function ContractDetailClient({
  contract,
  customer,
  cashTransactions,
}: {
  contract: Contract;
  customer: Customer | undefined;
  cashTransactions: CashTransaction[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [paymentModal, setPaymentModal] = useState(false);
  const [payAmount, setPayAmount] = useState(
    Math.max(0, contract.transaction_price - contract.amount_received)
  );
  const [payDate, setPayDate] = useState("2026-11-28");

  const [deliveryModal, setDeliveryModal] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState(contract.delivery_date || "2026-11-28");

  const [cancelModal, setCancelModal] = useState(false);
  const [cancelDate, setCancelDate] = useState("2026-10-15");
  const [cancelPolicy, setCancelPolicy] = useState<RefundPolicy>(contract.refund_policy);
  const [cancelReason, setCancelReason] = useState("Customer requested early termination");

  const allocation = useMemo(
    () =>
      allocateTransactionPrice(
        contract.transaction_price,
        contract.bike_ssp,
        contract.subscription_ssp
      ),
    [contract]
  );

  const schedule = useMemo(
    () => generateContractRevenueSchedule(contract, cashTransactions),
    [contract, cashTransactions]
  );

  const cancellationPreview = useMemo(
    () => calculateCancellationSettlement(contract, cancelDate, cancelPolicy),
    [contract, cancelDate, cancelPolicy]
  );

  const linkedTxs = useMemo(
    () => cashTransactions.filter((t) => t.contract_id === contract.id),
    [cashTransactions, contract.id]
  );

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await recordContractPaymentAction({
          contract_id: contract.id,
          amount: Number(payAmount),
          payment_date: payDate,
        });
        if (!res.ok) {
          toast.error(res.error || "Payment failed");
          return;
        }
        toast.success("Customer payment recorded & deferred revenue updated");
        setPaymentModal(false);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Error recording payment");
      }
    });
  };

  const handleDelivery = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await recordBikeDeliveryAndActivateAction({
          contract_id: contract.id,
          delivery_date: deliveryDate,
          activate_now: contract.status === "draft",
        });
        if (!res.ok) {
          toast.error(res.error || "Failed to update delivery");
          return;
        }
        toast.success("Bike delivery recorded & E-bike revenue recognised");
        setDeliveryModal(false);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Error");
      }
    });
  };

  const handleCancelContract = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await cancelContractAction({
          contract_id: contract.id,
          cancelled_at: cancelDate,
          cancellation_reason: cancelReason,
          refund_policy: cancelPolicy,
        });
        if (!res.ok) {
          toast.error(res.error || "Failed to cancel contract");
          return;
        }
        toast.success("Contract cancelled, future revenue halted & refund settled");
        setCancelModal(false);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Cancellation failed");
      }
    });
  };

  const totalRecognised = schedule.reduce((a, r) => a + r.totalRecognisedRevenue, 0);
  const currentLiability =
    schedule.length > 0 ? schedule[schedule.length - 1].closingContractLiability : 0;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/contracts">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-[#101827]">{contract.contract_code}</h2>
              <Badge
                variant={
                  contract.status === "active"
                    ? "success"
                    : contract.status === "cancelled"
                    ? "danger"
                    : contract.status === "completed"
                    ? "info"
                    : "neutral"
                }
              >
                {contract.status.toUpperCase()}
              </Badge>
            </div>
            <p className="text-xs text-[#64748B]">
              {customer?.full_name ?? "Customer"} ({customer?.customer_code}) · {contract.bike_model}{" "}
              · {contract.duration_months}-Month Bundled Contract
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {contract.status !== "cancelled" && (
            <>
              <Button variant="outline" size="sm" onClick={() => setPaymentModal(true)}>
                <CreditCard className="h-3.5 w-3.5 text-[#0EA5E9]" />
                Record Payment
              </Button>
              <Button variant="outline" size="sm" onClick={() => setDeliveryModal(true)}>
                <Truck className="h-3.5 w-3.5 text-[#16A34A]" />
                {contract.delivery_date ? "Update Delivery" : "Deliver Bike & Activate"}
              </Button>
              <Button variant="danger" size="sm" onClick={() => setCancelModal(true)}>
                <XCircle className="h-3.5 w-3.5" />
                Cancel Contract
              </Button>
            </>
          )}
        </div>
      </div>

      {/* 5 Required Tabs */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="obligations">Performance Obligations</TabsTrigger>
          <TabsTrigger value="schedule">Revenue Schedule ({schedule.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments ({linkedTxs.length})</TabsTrigger>
          <TabsTrigger value="cancellation">Cancellation History</TabsTrigger>
        </TabsList>

        {/* Tab 1: Overview */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
            <Card className="p-4">
              <div className="text-xs text-[#64748B]">Transaction Price</div>
              <div className="mt-1 text-lg font-bold tabular-nums">
                {formatINR(contract.transaction_price)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[#64748B]">Cash Collected</div>
              <div className="mt-1 text-lg font-bold text-[#0EA5E9] tabular-nums">
                {formatINR(contract.amount_received)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[#64748B]">Scheduled Recognised</div>
              <div className="mt-1 text-lg font-bold text-[#16A34A] tabular-nums">
                {formatINR(totalRecognised)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[#64748B]">Closing Liability</div>
              <div className="mt-1 text-lg font-bold tabular-nums">
                {formatINR(currentLiability)}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Contract Terms & Workflow Checklist</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-2.5">
                <div className="flex justify-between py-1 border-b">
                  <span className="text-[#64748B]">Customer</span>
                  <span className="font-medium">
                    {customer?.full_name} ({customer?.email})
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b">
                  <span className="text-[#64748B]">E-Bike Model</span>
                  <span className="font-medium">{contract.bike_model}</span>
                </div>
                <div className="flex justify-between py-1 border-b">
                  <span className="text-[#64748B]">Contract Term</span>
                  <span className="font-medium">
                    {formatIndianDate(contract.start_date)} → {formatIndianDate(contract.end_date)}{" "}
                    ({contract.duration_months} months)
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b">
                  <span className="text-[#64748B]">Bike Delivery Date</span>
                  <span className="font-medium">
                    {contract.delivery_date ? formatIndianDate(contract.delivery_date) : "Pending"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#64748B]">Refund Policy</span>
                  <span className="font-medium capitalize">
                    {contract.refund_policy.replace(/_/g, " ")}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-[#101827] mb-2">Ind AS 115 Workflow State</h4>
                {[
                  { label: "1. Customer onboarded", done: Boolean(customer) },
                  { label: "2. Bundled contract created", done: true },
                  {
                    label: "3. Relative SSP allocation verified",
                    done: allocation.isReconciled,
                  },
                  { label: "4. Customer payment recorded", done: contract.amount_received > 0 },
                  {
                    label: "5. Electric bike delivered (Point-in-time PO)",
                    done: Boolean(contract.delivery_date),
                  },
                  {
                    label: "6. Subscription activated (Over-time PO)",
                    done: contract.status !== "draft",
                  },
                ].map((step) => (
                  <div
                    key={step.label}
                    className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2"
                  >
                    <span>{step.label}</span>
                    {step.done ? (
                      <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                    ) : (
                      <Badge variant="neutral">Pending</Badge>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Performance Obligations */}
        <TabsContent value="obligations" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Ind AS 115 Step 1–3: Performance Obligations & SSP Allocation</CardTitle>
              <CardDescription>
                Allocated Price = Transaction Price × (Individual SSP / Total SSP)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-4 py-3">Performance Obligation</th>
                      <th className="px-4 py-3">Recognition Timing</th>
                      <th className="px-4 py-3 text-right">Standalone Price (SSP)</th>
                      <th className="px-4 py-3 text-right">SSP Share</th>
                      <th className="px-4 py-3 text-right">Allocated Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    <tr>
                      <td className="px-4 py-3 font-medium">
                        PO 1: Electric Bike Hardware ({contract.bike_model})
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="info">Point in Time (Delivery)</Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatINR(allocation.bikeSsp)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {allocation.bikeRatioPct}%
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatINR(allocation.bikeAllocation)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium">
                        PO 2: Mobility Subscription Service ({contract.duration_months} months)
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="success">Over Time (Straight-Line)</Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatINR(allocation.subscriptionSsp)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {allocation.subscriptionRatioPct}%
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatINR(allocation.subscriptionAllocation)}
                      </td>
                    </tr>
                    <tr className="bg-slate-50 font-bold">
                      <td className="px-4 py-3" colSpan={2}>
                        Total Bundled Contract
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatINR(allocation.totalSsp)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">100.00%</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#16A34A]">
                        {formatINR(allocation.totalAllocated)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                <div>
                  <strong>Formula Breakdown:</strong>
                </div>
                <div>
                  • E-Bike Allocation = {formatINR(allocation.transactionPrice)} × (
                  {formatINR(allocation.bikeSsp)} ÷ {formatINR(allocation.totalSsp)}) ={" "}
                  <strong>{formatINR(allocation.bikeAllocation)}</strong>
                </div>
                <div>
                  • Subscription Allocation = {formatINR(allocation.transactionPrice)} −{" "}
                  {formatINR(allocation.bikeAllocation)} ={" "}
                  <strong>{formatINR(allocation.subscriptionAllocation)}</strong> (Monthly:{" "}
                  {formatINR(allocation.subscriptionAllocation / contract.duration_months)}/mo)
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Revenue Schedule */}
        <TabsContent value="schedule">
          <Card>
            <CardHeader>
              <CardTitle>Monthly Revenue Recognition & Contract Liability Schedule</CardTitle>
              <CardDescription>
                Separates cash receipts from Ind AS 115 accounting revenue recognition.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {schedule.length === 0 ? (
                <p className="text-xs text-[#64748B] py-8 text-center">
                  Contract is in Draft status. Activate or record delivery to generate schedule.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b text-[11px] uppercase text-[#64748B]">
                      <tr>
                        <th className="px-3 py-2.5">Month</th>
                        <th className="px-3 py-2.5 text-right">Opening Liability</th>
                        <th className="px-3 py-2.5 text-right">Cash Received</th>
                        <th className="px-3 py-2.5 text-right">E-Bike Rev</th>
                        <th className="px-3 py-2.5 text-right">Sub Rev</th>
                        <th className="px-3 py-2.5 text-right">Adjustments</th>
                        <th className="px-3 py-2.5 text-right">Total Recognised</th>
                        <th className="px-3 py-2.5 text-right">Closing Liability</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y tabular-nums">
                      {schedule.map((row) => (
                        <tr key={row.periodMonth} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-medium">
                            {formatMonthLabel(row.periodMonth)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatINR(row.openingContractLiability)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-[#0EA5E9]">
                            {formatINR(row.cashReceived)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatINR(row.bikeRevenue)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {formatINR(row.subscriptionRevenue)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-amber-700">
                            {formatINR(row.adjustments)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-[#16A34A]">
                            {formatINR(row.totalRecognisedRevenue)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium">
                            {formatINR(row.closingContractLiability)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: Payments */}
        <TabsContent value="payments">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Contract Payment & Refund Ledger</CardTitle>
                <CardDescription>
                  Cash transactions linked directly to {contract.contract_code}
                </CardDescription>
              </div>
              {contract.status !== "cancelled" && (
                <Button size="sm" variant="emerald" onClick={() => setPaymentModal(true)}>
                  + Record Payment
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {linkedTxs.length === 0 ? (
                <p className="text-xs text-[#64748B] py-8 text-center">
                  No cash transactions recorded for this contract yet.
                </p>
              ) : (
                <div className="divide-y rounded-lg border border-[#E2E8F0] text-xs">
                  {linkedTxs.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between p-3">
                      <div>
                        <div className="font-medium text-[#172033]">{tx.description}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {formatIndianDate(tx.transaction_date)} · {tx.category.replace(/_/g, " ")}
                        </div>
                      </div>
                      <span
                        className={`font-semibold tabular-nums ${
                          tx.transaction_type === "receipt" ? "text-[#16A34A]" : "text-red-600"
                        }`}
                      >
                        {tx.transaction_type === "receipt" ? "+" : "−"}
                        {formatINR(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 5: Cancellation History */}
        <TabsContent value="cancellation">
          <Card>
            <CardHeader>
              <CardTitle>Cancellation & Settlement Status</CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              {contract.status === "cancelled" && contract.cancelled_at ? (
                <div className="space-y-4">
                  <div className="rounded-lg border border-red-200 bg-red-50/70 p-4 space-y-1">
                    <div className="font-semibold text-red-800">
                      Cancelled on {formatIndianDate(contract.cancelled_at)}
                    </div>
                    <p className="text-red-700">Reason: {contract.cancellation_reason}</p>
                    <p className="text-red-700">
                      Policy Applied:{" "}
                      <strong className="capitalize">
                        {contract.refund_policy.replace(/_/g, " ")}
                      </strong>{" "}
                      · Refund Paid: <strong>{formatINR(contract.refund_amount)}</strong>
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <p className="text-[#64748B] mb-3">
                    This contract has not been cancelled. Future subscription revenue continues as
                    scheduled.
                  </p>
                  <Button variant="danger" size="sm" onClick={() => setCancelModal(true)}>
                    Process Early Cancellation
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Record Payment Modal */}
      <Modal open={paymentModal} onOpenChange={setPaymentModal}>
        <ModalContent title={`Record Payment — ${contract.contract_code}`}>
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div>
              <Label htmlFor="payAmount">Amount Received (₹)</Label>
              <Input
                id="payAmount"
                type="number"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                required
              />
            </div>
            <div>
              <Label htmlFor="payDate">Receipt Date</Label>
              <Input
                id="payDate"
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPaymentModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Saving..." : "Save Receipt"}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* Delivery Modal */}
      <Modal open={deliveryModal} onOpenChange={setDeliveryModal}>
        <ModalContent title={`Bike Delivery & Activation — ${contract.contract_code}`}>
          <form onSubmit={handleDelivery} className="space-y-4">
            <p className="text-xs text-[#64748B]">
              Recording bike delivery satisfies Performance Obligation 1 (Point-in-time) and
              recognises {formatINR(allocation.bikeAllocation)} in the delivery month.
            </p>
            <div>
              <Label htmlFor="delDate">Delivery Date</Label>
              <Input
                id="delDate"
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeliveryModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Updating..." : "Confirm Delivery & Activate"}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* Cancel Contract Modal */}
      <Modal open={cancelModal} onOpenChange={setCancelModal}>
        <ModalContent
          title={`Cancel Contract — ${contract.contract_code}`}
          description="Stops future subscription revenue recognition and settles unearned customer balance."
          className="max-w-lg"
        >
          <form onSubmit={handleCancelContract} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cancelDate">Cancellation Date</Label>
                <Input
                  id="cancelDate"
                  type="date"
                  value={cancelDate}
                  onChange={(e) => setCancelDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <Label htmlFor="cancelPolicy">Refund Policy</Label>
                <SelectInput
                  id="cancelPolicy"
                  value={cancelPolicy}
                  onChange={(e) => setCancelPolicy(e.target.value as RefundPolicy)}
                >
                  <option value="pro_rata_refund">Pro-Rata Refund (100% unearned)</option>
                  <option value="partial_refund_fee">50% Partial Refund + Fee</option>
                  <option value="no_refund">No Refund (Forfeited Deposit)</option>
                </SelectInput>
              </div>
            </div>

            <div>
              <Label htmlFor="cancelReason">Reason</Label>
              <Input
                id="cancelReason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                required
              />
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5" />
                Ind AS 115 Settlement Preview
              </div>
              <div className="grid grid-cols-2 gap-1 tabular-nums">
                <span>Months Elapsed / Remaining:</span>
                <strong className="text-right">
                  {cancellationPreview.monthsRecognised}m / {cancellationPreview.monthsRemaining}m
                </strong>
                <span>Recognised Revenue to Date:</span>
                <strong className="text-right">
                  {formatINR(cancellationPreview.totalRecognisedBeforeCancel)}
                </strong>
                <span>Unearned Cash Liability:</span>
                <strong className="text-right">
                  {formatINR(cancellationPreview.unearnedCashBalance)}
                </strong>
                <span>Customer Refund Payable:</span>
                <strong className="text-right text-red-700">
                  {formatINR(cancellationPreview.refundAmount)}
                </strong>
                <span>Forfeited Settlement Revenue:</span>
                <strong className="text-right text-[#16A34A]">
                  {formatINR(cancellationPreview.forfeitedSettlementRevenue)}
                </strong>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCancelModal(false)}>
                Keep Active
              </Button>
              <Button type="submit" variant="danger" disabled={isPending}>
                {isPending ? "Processing..." : "Confirm Cancellation"}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
