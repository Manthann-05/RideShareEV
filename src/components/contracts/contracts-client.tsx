"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { PlusCircle, ExternalLink, Info } from "lucide-react";
import { toast } from "sonner";
import type { Contract, Customer } from "@/types/accounting";
import { contractSchema } from "@/lib/validation/schemas";
import { allocateTransactionPrice } from "@/lib/calculations/revenue";
import { createContractAction } from "@/actions/financial-actions";
import { formatIndianDate, formatINR } from "@/lib/utils/format";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { ExportActions } from "@/components/ui/export-actions";
import { KpiCard } from "@/components/ui/kpi-card";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Modal,
  ModalContent,
  SelectInput,
} from "@/components/ui/primitives";

type ContractFormValues = z.input<typeof contractSchema>;

const BIKE_PRESETS: Record<string, { tp: number; bikeSsp: number; subSsp: number; duration: number }> = {
  "VoltX Pro": { tp: 36000, bikeSsp: 30000, subSsp: 12000, duration: 12 },
  "EcoCity S1": { tp: 30000, bikeSsp: 24000, subSsp: 10000, duration: 12 },
  "UrbanGlide E2": { tp: 42000, bikeSsp: 32000, subSsp: 16000, duration: 18 },
  "CargoMax EV": { tp: 48000, bikeSsp: 38000, subSsp: 18000, duration: 24 },
};

export function ContractsClient({
  contracts,
  customers,
}: {
  contracts: Contract[];
  customers: Customer[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedCustomerId = searchParams.get("customerId") || "";

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(Boolean(preselectedCustomerId));
  const [isPending, startTransition] = useTransition();

  const customerMap = useMemo(() => {
    const map = new Map<string, Customer>();
    for (const c of customers) map.set(c.id, c);
    return map;
  }, [customers]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ContractFormValues>({
    resolver: zodResolver(contractSchema),
    defaultValues: {
      customer_id: preselectedCustomerId || customers[0]?.id || "",
      bike_model: "VoltX Pro",
      start_date: "2026-11-01",
      duration_months: 12,
      transaction_price: 36000,
      bike_ssp: 30000,
      subscription_ssp: 12000,
      amount_received: 36000,
      delivery_date: "2026-11-05",
      status: "active",
      refund_policy: "pro_rata_refund",
    },
  });

  const watchedTp = Number(watch("transaction_price") || 0);
  const watchedBikeSsp = Number(watch("bike_ssp") || 0);
  const watchedSubSsp = Number(watch("subscription_ssp") || 0);

  const liveAllocation = useMemo(() => {
    try {
      if (watchedTp > 0 && watchedBikeSsp + watchedSubSsp > 0) {
        return allocateTransactionPrice(watchedTp, watchedBikeSsp, watchedSubSsp);
      }
      return null;
    } catch {
      return null;
    }
  }, [watchedTp, watchedBikeSsp, watchedSubSsp]);

  const handleModelChange = (model: string) => {
    setValue("bike_model", model);
    const preset = BIKE_PRESETS[model];
    if (preset) {
      setValue("transaction_price", preset.tp);
      setValue("bike_ssp", preset.bikeSsp);
      setValue("subscription_ssp", preset.subSsp);
      setValue("duration_months", preset.duration);
      setValue("amount_received", preset.tp);
    }
  };

  const onSubmit = (values: ContractFormValues) => {
    startTransition(async () => {
      try {
        const res = await createContractAction(values);
        if (!res.ok) {
          toast.error(res.error || "Failed to create contract");
          return;
        }
        toast.success(
          `Contract ${res.data?.contract_code} created & Ind AS 115 schedule generated!`
        );
        setModalOpen(false);
        reset();
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to save contract");
      }
    });
  };

  const filteredContracts = useMemo(() => {
    return contracts
      .filter((c) => statusFilter === "all" || c.status === statusFilter)
      .map((c) => {
        const cust = customerMap.get(c.customer_id);
        const alloc = allocateTransactionPrice(
          c.transaction_price,
          c.bike_ssp,
          c.subscription_ssp
        );
        return {
          ...c,
          customerName: cust?.full_name ?? "Unknown",
          customerCode: cust?.customer_code ?? "—",
          bikeAllocation: alloc.bikeAllocation,
          subscriptionAllocation: alloc.subscriptionAllocation,
        };
      });
  }, [contracts, statusFilter, customerMap]);

  const contractRegisterReport = {
    title: "Contract Register",
    financialPeriod: "All records",
    headers: ["Contract ID", "Customer", "Model", "Term", "Transaction Price", "Collected", "Status"],
    rows: contracts.map((contract) => [
      contract.contract_code,
      customerMap.get(contract.customer_id)?.full_name ?? "Unknown",
      contract.bike_model,
      `${contract.duration_months} months`,
      formatINR(contract.transaction_price),
      formatINR(contract.amount_received),
      contract.status.toUpperCase(),
    ]),
    totalsRow: [
      "Total",
      "",
      "",
      "",
      formatINR(contracts.reduce((total, contract) => total + contract.transaction_price, 0)),
      formatINR(contracts.reduce((total, contract) => total + contract.amount_received, 0)),
      "",
    ],
    filenameBase: "RideShareEV-Contract-Register",
  };
  const allocationReport = {
    title: "Ind AS 115 Allocation Report",
    financialPeriod: "All records",
    headers: ["Contract", "Transaction Price", "Bike SSP", "Subscription SSP", "Bike Allocation", "Subscription Allocation"],
    rows: contracts.map((contract) => {
      const allocation = allocateTransactionPrice(
        contract.transaction_price,
        contract.bike_ssp,
        contract.subscription_ssp
      );
      return [
        contract.contract_code,
        formatINR(allocation.transactionPrice),
        formatINR(allocation.bikeSsp),
        formatINR(allocation.subscriptionSsp),
        formatINR(allocation.bikeAllocation),
        formatINR(allocation.subscriptionAllocation),
      ];
    }),
    formulaNotes: ["Allocated Price = Transaction Price × (Individual SSP ÷ Total SSP)"],
    filenameBase: "RideShareEV-IndAS115-Allocation",
  };

  const columns: ColumnDef<(typeof filteredContracts)[number]>[] = [
    {
      key: "contract_code",
      header: "Contract ID",
      sortValue: (r) => r.contract_code,
      render: (r) => (
        <Link
          href={`/contracts/${r.id}`}
          className="font-mono text-xs font-semibold text-[#0EA5E9] hover:underline"
        >
          {r.contract_code}
        </Link>
      ),
    },
    {
      key: "customerName",
      header: "Customer",
      sortValue: (r) => r.customerName,
      render: (r) => (
        <div>
          <div className="font-medium text-[#172033]">{r.customerName}</div>
          <div className="text-[11px] text-[#64748B]">{r.customerCode}</div>
        </div>
      ),
    },
    {
      key: "bike_model",
      header: "E-Bike & Term",
      sortValue: (r) => r.bike_model,
      render: (r) => (
        <div>
          <div className="font-medium">{r.bike_model}</div>
          <div className="text-[11px] text-[#64748B]">
            {formatIndianDate(r.start_date)} ({r.duration_months}m)
          </div>
        </div>
      ),
    },
    {
      key: "transaction_price",
      header: "Transaction Price",
      align: "right",
      sortValue: (r) => r.transaction_price,
      render: (r) => <span className="font-semibold">{formatINR(r.transaction_price)}</span>,
    },
    {
      key: "allocation",
      header: "Ind AS 115 Split",
      align: "right",
      render: (r) => (
        <div className="text-[11px]">
          <div>Bike: {formatINR(r.bikeAllocation)}</div>
          <div className="text-[#16A34A]">Sub: {formatINR(r.subscriptionAllocation)}</div>
        </div>
      ),
    },
    {
      key: "amount_received",
      header: "Collected",
      align: "right",
      sortValue: (r) => r.amount_received,
      render: (r) => (
        <div>
          <div className="font-medium">{formatINR(r.amount_received)}</div>
          <div className="text-[10px] text-[#64748B]">
            {r.amount_received >= r.transaction_price
              ? "Fully Paid"
              : r.amount_received > 0
              ? "Partial"
              : "Unpaid"}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (r) => r.status,
      render: (r) => (
        <Badge
          variant={
            r.status === "active"
              ? "success"
              : r.status === "cancelled"
              ? "danger"
              : r.status === "completed"
              ? "info"
              : "neutral"
          }
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: "view",
      header: "",
      align: "right",
      render: (r) => (
        <Link
          href={`/contracts/${r.id}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#0EA5E9] hover:underline"
        >
          Inspect <ExternalLink className="h-3 w-3" />
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#101827]">
            Bundled EV Contracts & Subscriptions
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Create bundled E-bike + subscription contracts, auto-allocate SSP under Ind AS 115,
            and manage deliveries or cancellations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportActions reports={[contractRegisterReport, allocationReport]} />
          <Button variant="emerald" size="md" onClick={() => setModalOpen(true)}>
            <PlusCircle className="h-4 w-4" />
            New Contract
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <KpiCard title="Total Contracts" value={String(contracts.length)} accent="navy" />
        <KpiCard
          title="Active Subscriptions"
          value={String(contracts.filter((c) => c.status === "active").length)}
          accent="emerald"
        />
        <KpiCard
          title="Completed"
          value={String(contracts.filter((c) => c.status === "completed").length)}
          accent="sky"
        />
        <KpiCard
          title="Cancelled"
          value={String(contracts.filter((c) => c.status === "cancelled").length)}
          accent="red"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Contract Register</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            data={filteredContracts}
            columns={columns}
            rowKey={(r) => r.id}
            searchPlaceholder="Search contract ID, customer, or model..."
            searchFilter={(r, q) =>
              r.contract_code.toLowerCase().includes(q) ||
              r.customerName.toLowerCase().includes(q) ||
              r.bike_model.toLowerCase().includes(q)
            }
            filterOptions={[
              { label: "All Statuses", value: "all" },
              { label: "Active", value: "active" },
              { label: "Completed", value: "completed" },
              { label: "Cancelled", value: "cancelled" },
              { label: "Draft", value: "draft" },
            ]}
            filterValue={statusFilter}
            onFilterChange={setStatusFilter}
            onRowClick={(r) => router.push(`/contracts/${r.id}`)}
          />
        </CardContent>
      </Card>

      {/* Create Contract Modal */}
      <Modal open={modalOpen} onOpenChange={setModalOpen}>
        <ModalContent
          title="Create Bundled EV Contract"
          description="Step 1–4: Select customer, enter transaction price & SSPs, record payment & bike delivery."
          className="max-w-2xl"
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="customer_id">Customer *</Label>
                <SelectInput id="customer_id" {...register("customer_id")}>
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.customer_code} — {c.full_name}
                    </option>
                  ))}
                </SelectInput>
                {errors.customer_id && (
                  <p className="mt-1 text-xs text-red-600">{errors.customer_id.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="bike_model">E-Bike Model *</Label>
                <SelectInput
                  id="bike_model"
                  {...register("bike_model")}
                  onChange={(e) => handleModelChange(e.target.value)}
                >
                  {Object.keys(BIKE_PRESETS).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </SelectInput>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="start_date">Start Date *</Label>
                <Input id="start_date" type="date" {...register("start_date")} />
                {errors.start_date && (
                  <p className="mt-1 text-xs text-red-600">{errors.start_date.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="duration_months">Duration (Months) *</Label>
                <Input
                  id="duration_months"
                  type="number"
                  min={1}
                  max={60}
                  {...register("duration_months")}
                />
                {errors.duration_months && (
                  <p className="mt-1 text-xs text-red-600">{errors.duration_months.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="delivery_date">Bike Delivery Date</Label>
                <Input id="delivery_date" type="date" {...register("delivery_date")} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="transaction_price">Transaction Price (₹) *</Label>
                <Input
                  id="transaction_price"
                  type="number"
                  step="0.01"
                  {...register("transaction_price")}
                />
                {errors.transaction_price && (
                  <p className="mt-1 text-xs text-red-600">{errors.transaction_price.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="bike_ssp">E-Bike SSP (₹) *</Label>
                <Input id="bike_ssp" type="number" step="0.01" {...register("bike_ssp")} />
                {errors.bike_ssp && (
                  <p className="mt-1 text-xs text-red-600">{errors.bike_ssp.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="subscription_ssp">Subscription SSP (₹) *</Label>
                <Input
                  id="subscription_ssp"
                  type="number"
                  step="0.01"
                  {...register("subscription_ssp")}
                />
              </div>
            </div>

            {/* Live Ind AS 115 Allocation Preview */}
            {liveAllocation && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[#101827] mb-1.5">
                  <Info className="h-3.5 w-3.5 text-[#16A34A]" />
                  Live Ind AS 115 Relative SSP Allocation Preview
                </div>
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div>
                    <span className="text-[#64748B]">Total SSP:</span>{" "}
                    <strong>{formatINR(liveAllocation.totalSsp)}</strong>
                  </div>
                  <div>
                    <span className="text-[#64748B]">
                      E-Bike ({liveAllocation.bikeRatioPct}%):
                    </span>{" "}
                    <strong className="text-[#101827]">
                      {formatINR(liveAllocation.bikeAllocation)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#64748B]">
                      Subscription ({liveAllocation.subscriptionRatioPct}%):
                    </span>{" "}
                    <strong className="text-[#16A34A]">
                      {formatINR(liveAllocation.subscriptionAllocation)}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <Label htmlFor="amount_received">Initial Amount Received (₹)</Label>
                <Input
                  id="amount_received"
                  type="number"
                  step="0.01"
                  {...register("amount_received")}
                />
                {errors.amount_received && (
                  <p className="mt-1 text-xs text-red-600">{errors.amount_received.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="status">Contract Status</Label>
                <SelectInput id="status" {...register("status")}>
                  <option value="active">Active (Recognise Revenue)</option>
                  <option value="draft">Draft</option>
                </SelectInput>
              </div>
              <div>
                <Label htmlFor="refund_policy">Cancellation Policy</Label>
                <SelectInput id="refund_policy" {...register("refund_policy")}>
                  <option value="pro_rata_refund">Pro-Rata Refund</option>
                  <option value="partial_refund_fee">50% Partial Refund + Fee</option>
                  <option value="no_refund">No Refund (Forfeited)</option>
                </SelectInput>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending ? "Creating Contract..." : "Create & Allocate Revenue"}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>
    </div>
  );
}
