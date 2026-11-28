"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  UserPlus,
  Edit3,
  Eye,
  FileText,
  ArrowRight,
  Phone,
  Mail,
} from "lucide-react";
import { toast } from "sonner";
import type { CashTransaction, Contract, Customer } from "@/types/accounting";
import { customerSchema } from "@/lib/validation/schemas";
import { createCustomerAction, updateCustomerAction } from "@/actions/financial-actions";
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
import { z } from "zod";

type CustomerFormValues = z.input<typeof customerSchema>;

export function CustomersClient({
  customers,
  contracts,
  cashTransactions,
}: {
  customers: Customer[];
  contracts: Contract[];
  cashTransactions: CashTransaction[];
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      full_name: "",
      email: "",
      phone: "+91 ",
      status: "active",
    },
  });

  const openAdd = () => {
    reset({ full_name: "", email: "", phone: "+91 ", status: "active" });
    setEditingCustomer(null);
    setAddOpen(true);
  };

  const openEdit = (c: Customer) => {
    reset({
      full_name: c.full_name,
      email: c.email,
      phone: c.phone,
      status: c.status,
    });
    setEditingCustomer(c);
    setAddOpen(true);
  };

  const onSubmit = (values: CustomerFormValues) => {
    startTransition(async () => {
      try {
        const res = editingCustomer
          ? await updateCustomerAction(editingCustomer.id, values)
          : await createCustomerAction(values);

        if (!res.ok) {
          toast.error(res.error || "Failed to save customer");
          return;
        }
        toast.success(
          editingCustomer ? "Customer updated successfully" : "New customer registered"
        );
        setAddOpen(false);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Operation failed");
      }
    });
  };

  const enrichedCustomers = useMemo(() => {
    return customers
      .filter((c) => statusFilter === "all" || c.status === statusFilter)
      .map((c) => {
        const custContracts = contracts.filter((con) => con.customer_id === c.id);
        const totalContractValue = custContracts.reduce(
          (sum, con) => sum + con.transaction_price,
          0
        );
        const totalPaid = custContracts.reduce((sum, con) => sum + con.amount_received, 0);
        return {
          ...c,
          contractCount: custContracts.length,
          totalContractValue,
          totalPaid,
        };
      });
  }, [customers, contracts, statusFilter]);

  const columns: ColumnDef<(typeof enrichedCustomers)[number]>[] = [
    {
      key: "customer_code",
      header: "Customer ID",
      sortValue: (r) => r.customer_code,
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-[#101827]">
          {r.customer_code}
        </span>
      ),
    },
    {
      key: "full_name",
      header: "Customer Name",
      sortValue: (r) => r.full_name,
      render: (r) => (
        <div>
          <div className="font-medium text-[#172033]">{r.full_name}</div>
          <div className="text-[11px] text-[#64748B]">{r.email}</div>
        </div>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      render: (r) => <span className="text-[#64748B] tabular-nums">{r.phone}</span>,
    },
    {
      key: "created_at",
      header: "Registered",
      sortValue: (r) => r.created_at,
      render: (r) => <span>{formatIndianDate(r.created_at)}</span>,
    },
    {
      key: "contractCount",
      header: "Contracts",
      align: "center",
      sortValue: (r) => r.contractCount,
      render: (r) => <Badge variant="neutral">{r.contractCount}</Badge>,
    },
    {
      key: "totalPaid",
      header: "Amount Received",
      align: "right",
      sortValue: (r) => r.totalPaid,
      render: (r) => <span className="font-medium">{formatINR(r.totalPaid)}</span>,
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
              : r.status === "churned"
              ? "danger"
              : "neutral"
          }
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              setViewingCustomer(r);
            }}
            title="View Profile & History"
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              openEdit(r);
            }}
            title="Edit Customer"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const viewingContracts = viewingCustomer
    ? contracts.filter((c) => c.customer_id === viewingCustomer.id)
    : [];
  const viewingPayments = viewingCustomer
    ? cashTransactions.filter((t) => t.customer_id === viewingCustomer.id)
    : [];
  const customerRegisterReport = {
    title: "Customer Register",
    financialPeriod: "All records",
    headers: ["Customer ID", "Full Name", "Email", "Phone", "Status", "Registered"],
    rows: customers.map((customer) => [
      customer.customer_code,
      customer.full_name,
      customer.email,
      customer.phone,
      customer.status.toUpperCase(),
      formatIndianDate(customer.created_at),
    ]),
    totalsRow: [`Total Customers: ${customers.length}`, "", "", "", "", ""],
    filenameBase: "RideShareEV-Customer-Register",
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#101827]">
            Customer Directory & Subscriptions
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Manage EV subscribers, view bundled contracts, and inspect payment history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportActions reports={[customerRegisterReport]} />
          <Link href="/contracts">
            <Button variant="outline" size="md">
              <FileText className="h-4 w-4 text-[#0EA5E9]" />
              View All Contracts
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
          <Button variant="emerald" size="md" onClick={openAdd}>
            <UserPlus className="h-4 w-4" />
            Add Customer
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <KpiCard title="Total Customers" value={String(customers.length)} accent="navy" />
        <KpiCard
          title="Active Customers"
          value={String(customers.filter((c) => c.status === "active").length)}
          accent="emerald"
        />
        <KpiCard
          title="Churned / Cancelled"
          value={String(customers.filter((c) => c.status === "churned").length)}
          accent="red"
        />
        <KpiCard
          title="Total Collections"
          value={formatINR(contracts.reduce((a, c) => a + c.amount_received, 0))}
          accent="sky"
        />
      </div>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle>Registered Customers</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable
            data={enrichedCustomers}
            columns={columns}
            rowKey={(r) => r.id}
            searchPlaceholder="Search by name, code, email, or phone..."
            searchFilter={(r, q) =>
              r.full_name.toLowerCase().includes(q) ||
              r.customer_code.toLowerCase().includes(q) ||
              r.email.toLowerCase().includes(q) ||
              r.phone.toLowerCase().includes(q)
            }
            filterOptions={[
              { label: "All Statuses", value: "all" },
              { label: "Active", value: "active" },
              { label: "Churned", value: "churned" },
              { label: "Inactive", value: "inactive" },
            ]}
            filterValue={statusFilter}
            onFilterChange={setStatusFilter}
            onRowClick={(r) => setViewingCustomer(r)}
          />
        </CardContent>
      </Card>

      {/* Add/Edit Customer Modal */}
      <Modal open={addOpen} onOpenChange={setAddOpen}>
        <ModalContent
          title={editingCustomer ? `Edit ${editingCustomer.customer_code}` : "Register New Customer"}
          description="Customer details are persisted to the database and linked to Ind AS 115 contracts."
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <Label htmlFor="full_name">Full Name *</Label>
              <Input id="full_name" placeholder="e.g. Aarav Sharma" {...register("full_name")} />
              {errors.full_name && (
                <p className="mt-1 text-xs text-red-600">{errors.full_name.message}</p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="email">Email Address *</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="aarav@example.in"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="phone">Phone Number *</Label>
                <Input id="phone" placeholder="+91 98201 12345" {...register("phone")} />
                {errors.phone && (
                  <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>
                )}
              </div>
            </div>
            <div>
              <Label htmlFor="status">Customer Status</Label>
              <SelectInput id="status" {...register("status")}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="churned">Churned</option>
              </SelectInput>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={isPending}>
                {isPending
                  ? "Saving..."
                  : editingCustomer
                  ? "Save Changes"
                  : "Create Customer"}
              </Button>
            </div>
          </form>
        </ModalContent>
      </Modal>

      {/* View Customer Profile Modal */}
      <Modal
        open={Boolean(viewingCustomer)}
        onOpenChange={(open) => !open && setViewingCustomer(null)}
      >
        <ModalContent
          title={viewingCustomer ? `${viewingCustomer.full_name} (${viewingCustomer.customer_code})` : ""}
          description="Customer profile, contracts, and payment ledger."
          className="max-w-2xl"
        >
          {viewingCustomer && (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3">
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-[#64748B]" />
                  <span className="truncate">{viewingCustomer.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#64748B]" />
                  <span>{viewingCustomer.phone}</span>
                </div>
                <div>
                  Registered: <strong>{formatIndianDate(viewingCustomer.created_at)}</strong>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold text-[#101827]">
                    Contracts ({viewingContracts.length})
                  </h4>
                  <Link href={`/contracts?customerId=${viewingCustomer.id}`}>
                    <Button size="sm" variant="outline">
                      + New Contract for Customer
                    </Button>
                  </Link>
                </div>
                {viewingContracts.length === 0 ? (
                  <p className="text-[#64748B] py-3 border rounded-lg text-center">
                    No contracts created yet.
                  </p>
                ) : (
                  <div className="divide-y rounded-lg border border-[#E2E8F0]">
                    {viewingContracts.map((c) => (
                      <Link
                        key={c.id}
                        href={`/contracts/${c.id}`}
                        className="flex items-center justify-between p-3 hover:bg-slate-50"
                      >
                        <div>
                          <div className="font-semibold text-[#101827]">
                            {c.contract_code} — {c.bike_model}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {formatIndianDate(c.start_date)} to {formatIndianDate(c.end_date)} (
                            {c.duration_months}m)
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold tabular-nums">
                            {formatINR(c.transaction_price)}
                          </div>
                          <Badge
                            variant={
                              c.status === "active"
                                ? "success"
                                : c.status === "cancelled"
                                ? "danger"
                                : "info"
                            }
                          >
                            {c.status}
                          </Badge>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-semibold text-[#101827] mb-2">
                  Payment & Refund History ({viewingPayments.length})
                </h4>
                {viewingPayments.length === 0 ? (
                  <p className="text-[#64748B] py-3 border rounded-lg text-center">
                    No cash transactions linked.
                  </p>
                ) : (
                  <div className="divide-y rounded-lg border border-[#E2E8F0]">
                    {viewingPayments.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between p-2.5">
                        <div>
                          <div className="font-medium text-[#172033]">{tx.description}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {formatIndianDate(tx.transaction_date)} ·{" "}
                            {tx.category.replace(/_/g, " ")}
                          </div>
                        </div>
                        <span
                          className={`font-semibold tabular-nums ${
                            tx.transaction_type === "receipt"
                              ? "text-[#16A34A]"
                              : "text-red-600"
                          }`}
                        >
                          {tx.transaction_type === "receipt" ? "+" : "−"}
                          {formatINR(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
