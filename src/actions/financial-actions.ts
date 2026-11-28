"use server";

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  businessSettingsSchema,
  cancellationSchema,
  cashTransactionSchema,
  contractSchema,
  customerSchema,
  expenseSchema,
} from "@/lib/validation/schemas";
import {
  getDatabaseSnapshot,
  loadDemoDatasetIntoStorage,
  mutateLocalDb,
  syncRevenueRecordsForContract,
} from "@/lib/db/repository";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  addMonthsToPeriod,
  buildRevenueRecordsForContracts,
  calculateCancellationSettlement,
} from "@/lib/calculations/revenue";
import type { CashTransaction, Contract, Customer, Expense } from "@/types/accounting";

const ADMIN_COOKIE = "rideshareev_admin_session";

async function assertWriteAccess(): Promise<void> {
  const cookieStore = await cookies();
  const mode = cookieStore.get("rideshareev_access_mode")?.value;
  // Professor read-only mode blocks mutations unless switched to Editor/Admin mode
  if (mode === "professor_readonly") {
    throw new Error(
      "Professor Read-Only Mode is active. Switch to Admin / Editor mode in Settings or Topbar to modify records."
    );
  }
}

function revalidateAll() {
  const paths = [
    "/dashboard",
    "/customers",
    "/contracts",
    "/revenue",
    "/contribution",
    "/break-even",
    "/cash-budget",
    "/statements",
    "/scenarios",
    "/verification",
    "/reports",
    "/settings",
  ];
  for (const p of paths) {
    revalidatePath(p);
  }
}

export async function setAccessModeAction(formData: {
  mode: "editor" | "professor_readonly";
  passcode?: string;
}) {
  const cookieStore = await cookies();
  if (formData.mode === "professor_readonly") {
    cookieStore.set("rideshareev_access_mode", "professor_readonly", {
      path: "/",
      httpOnly: false,
      sameSite: "lax",
    });
    cookieStore.delete(ADMIN_COOKIE);
    return { ok: true, mode: "professor_readonly" as const };
  }

  const expected = process.env.ADMIN_ACCESS_CODE || "rideshare2026";
  if (formData.passcode && formData.passcode !== expected) {
    return { ok: false, error: "Invalid administrator passcode." };
  }

  cookieStore.set("rideshareev_access_mode", "editor", {
    path: "/",
    httpOnly: false,
    sameSite: "lax",
  });
  cookieStore.set(ADMIN_COOKIE, "verified", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
  });
  return { ok: true, mode: "editor" as const };
}

export async function createCustomerAction(input: unknown) {
  await assertWriteAccess();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid customer data" };
  }

  const snapshot = await getDatabaseSnapshot();
  const duplicateEmail = snapshot.customers.find(
    (c) => c.email.toLowerCase() === parsed.data.email.toLowerCase()
  );
  if (duplicateEmail) {
    return { ok: false, error: `Customer with email ${parsed.data.email} already exists.` };
  }

  const nextNum = snapshot.customers.length + 1;
  const code = `CUST-${String(nextNum).padStart(3, "0")}`;
  const newCustomer: Customer = {
    id: crypto.randomUUID(),
    customer_code: code,
    full_name: parsed.data.full_name,
    email: parsed.data.email,
    phone: parsed.data.phone,
    status: parsed.data.status,
    is_demo: false,
    created_at: new Date().toISOString(),
  };

  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => ({
      ...db,
      customers: [...db.customers, newCustomer],
    }));
  } else {
    const { error } = await supabase.from("customers").insert(newCustomer);
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true, data: newCustomer };
}

export async function updateCustomerAction(id: string, input: unknown) {
  await assertWriteAccess();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid customer data" };
  }

  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => ({
      ...db,
      customers: db.customers.map((c) => (c.id === id ? { ...c, ...parsed.data } : c)),
    }));
  } else {
    const { error } = await supabase.from("customers").update(parsed.data).eq("id", id);
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true };
}

export async function createContractAction(input: unknown) {
  await assertWriteAccess();
  const parsed = contractSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid contract data" };
  }

  const snapshot = await getDatabaseSnapshot();
  const customer = snapshot.customers.find((c) => c.id === parsed.data.customer_id);
  if (!customer) {
    return { ok: false, error: "Selected customer does not exist." };
  }

  // Duplicate active contract check for same customer + bike model + start date
  const duplicate = snapshot.contracts.find(
    (c) =>
      c.customer_id === parsed.data.customer_id &&
      c.start_date === parsed.data.start_date &&
      c.bike_model.toLowerCase() === parsed.data.bike_model.toLowerCase() &&
      c.status !== "cancelled"
  );
  if (duplicate) {
    return {
      ok: false,
      error: `Duplicate contract detected (${duplicate.contract_code}) for this customer on the same start date.`,
    };
  }

  const endMonth = addMonthsToPeriod(parsed.data.start_date, parsed.data.duration_months - 1);
  const [ey, em] = endMonth.split("-").map(Number);
  const lastDay = new Date(ey, em, 0).getDate();
  const endDate = `${endMonth}-${String(lastDay).padStart(2, "0")}`;

  const nextNum = snapshot.contracts.length + 1;
  const contractCode = `CON-${String(nextNum).padStart(3, "0")}`;
  const now = new Date().toISOString();
  const contractId = crypto.randomUUID();

  const newContract: Contract = {
    id: contractId,
    contract_code: contractCode,
    customer_id: parsed.data.customer_id,
    bike_model: parsed.data.bike_model,
    start_date: parsed.data.start_date,
    end_date: endDate,
    duration_months: parsed.data.duration_months,
    transaction_price: parsed.data.transaction_price,
    bike_ssp: parsed.data.bike_ssp,
    subscription_ssp: parsed.data.subscription_ssp,
    amount_received: parsed.data.amount_received,
    delivery_date: parsed.data.delivery_date || null,
    status: parsed.data.status,
    refund_policy: parsed.data.refund_policy,
    cancelled_at: null,
    cancellation_reason: null,
    refund_amount: 0,
    is_demo: false,
    created_at: now,
    updated_at: now,
  };

  const initialReceipt: CashTransaction | null =
    parsed.data.amount_received > 0
      ? {
          id: crypto.randomUUID(),
          description: `Contract payment received — ${contractCode} (${customer.full_name})`,
          transaction_type: "receipt",
          category: "customer_advance",
          amount: parsed.data.amount_received,
          transaction_date: parsed.data.start_date,
          customer_id: customer.id,
          contract_id: contractId,
          is_demo: false,
          created_at: now,
        }
      : null;

  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => {
      const contracts = [...db.contracts, newContract];
      const cash_transactions = initialReceipt
        ? [...db.cash_transactions, initialReceipt]
        : db.cash_transactions;
      return {
        ...db,
        contracts,
        cash_transactions,
        revenue_records: buildRevenueRecordsForContracts(contracts, cash_transactions),
      };
    });
  } else {
    const { error } = await supabase.from("contracts").insert(newContract);
    if (error) return { ok: false, error: error.message };
    if (initialReceipt) {
      await supabase.from("cash_transactions").insert(initialReceipt);
    }
    await syncRevenueRecordsForContract(contractId);
  }

  revalidateAll();
  return { ok: true, data: newContract };
}

export async function recordContractPaymentAction(input: {
  contract_id: string;
  amount: number;
  payment_date: string;
  description?: string;
}) {
  await assertWriteAccess();
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return { ok: false, error: "Payment amount must be positive." };
  }

  const snapshot = await getDatabaseSnapshot();
  const contract = snapshot.contracts.find((c) => c.id === input.contract_id);
  if (!contract) return { ok: false, error: "Contract not found." };
  const customer = snapshot.customers.find((c) => c.id === contract.customer_id);

  const tx: CashTransaction = {
    id: crypto.randomUUID(),
    description:
      input.description?.trim() ||
      `Subscription payment — ${contract.contract_code} (${customer?.full_name ?? "Customer"})`,
    transaction_type: "receipt",
    category: "subscription_collection",
    amount: input.amount,
    transaction_date: input.payment_date,
    customer_id: contract.customer_id,
    contract_id: contract.id,
    is_demo: false,
    created_at: new Date().toISOString(),
  };

  const newAmountReceived = Number((contract.amount_received + input.amount).toFixed(2));
  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => {
      const contracts = db.contracts.map((c) =>
        c.id === contract.id
          ? { ...c, amount_received: newAmountReceived, updated_at: new Date().toISOString() }
          : c
      );
      const cash_transactions = [...db.cash_transactions, tx];
      return {
        ...db,
        contracts,
        cash_transactions,
        revenue_records: buildRevenueRecordsForContracts(contracts, cash_transactions),
      };
    });
  } else {
    await supabase.from("cash_transactions").insert(tx);
    await supabase
      .from("contracts")
      .update({ amount_received: newAmountReceived, updated_at: new Date().toISOString() })
      .eq("id", contract.id);
    await syncRevenueRecordsForContract(contract.id);
  }

  revalidateAll();
  return { ok: true };
}

export async function recordBikeDeliveryAndActivateAction(input: {
  contract_id: string;
  delivery_date: string;
  activate_now: boolean;
}) {
  await assertWriteAccess();
  const snapshot = await getDatabaseSnapshot();
  const contract = snapshot.contracts.find((c) => c.id === input.contract_id);
  if (!contract) return { ok: false, error: "Contract not found." };

  const newStatus = input.activate_now ? "active" : contract.status;
  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => {
      const contracts = db.contracts.map((c) =>
        c.id === contract.id
          ? {
              ...c,
              delivery_date: input.delivery_date,
              status: newStatus,
              updated_at: new Date().toISOString(),
            }
          : c
      );
      return {
        ...db,
        contracts,
        revenue_records: buildRevenueRecordsForContracts(contracts, db.cash_transactions),
      };
    });
  } else {
    await supabase
      .from("contracts")
      .update({
        delivery_date: input.delivery_date,
        status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", contract.id);
    await syncRevenueRecordsForContract(contract.id);
  }

  revalidateAll();
  return { ok: true };
}

export async function cancelContractAction(input: unknown) {
  await assertWriteAccess();
  const parsed = cancellationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid cancellation request" };
  }

  const snapshot = await getDatabaseSnapshot();
  const contract = snapshot.contracts.find((c) => c.id === parsed.data.contract_id);
  if (!contract) return { ok: false, error: "Contract not found." };
  if (contract.status === "cancelled") {
    return { ok: false, error: "Contract is already cancelled." };
  }

  const settlement = calculateCancellationSettlement(
    contract,
    parsed.data.cancelled_at,
    parsed.data.refund_policy,
    parsed.data.custom_refund_amount
  );

  const customer = snapshot.customers.find((c) => c.id === contract.customer_id);
  const refundTx: CashTransaction | null =
    settlement.refundAmount > 0
      ? {
          id: crypto.randomUUID(),
          description: `Cancellation refund — ${contract.contract_code} (${customer?.full_name ?? "Customer"})`,
          transaction_type: "payment",
          category: "refund",
          amount: settlement.refundAmount,
          transaction_date: parsed.data.cancelled_at,
          customer_id: contract.customer_id,
          contract_id: contract.id,
          is_demo: false,
          created_at: new Date().toISOString(),
        }
      : null;

  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => {
      const contracts = db.contracts.map((c) =>
        c.id === contract.id
          ? {
              ...c,
              status: "cancelled" as const,
              refund_policy: parsed.data.refund_policy,
              cancelled_at: parsed.data.cancelled_at,
              cancellation_reason: parsed.data.cancellation_reason,
              refund_amount: settlement.refundAmount,
              updated_at: new Date().toISOString(),
            }
          : c
      );
      const cash_transactions = refundTx ? [...db.cash_transactions, refundTx] : db.cash_transactions;
      return {
        ...db,
        contracts,
        cash_transactions,
        revenue_records: buildRevenueRecordsForContracts(contracts, cash_transactions),
      };
    });
  } else {
    await supabase
      .from("contracts")
      .update({
        status: "cancelled",
        refund_policy: parsed.data.refund_policy,
        cancelled_at: parsed.data.cancelled_at,
        cancellation_reason: parsed.data.cancellation_reason,
        refund_amount: settlement.refundAmount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", contract.id);

    if (refundTx) {
      await supabase.from("cash_transactions").insert(refundTx);
    }
    await syncRevenueRecordsForContract(contract.id);
  }

  revalidateAll();
  return { ok: true, settlement };
}

export async function createCashTransactionAction(input: unknown) {
  await assertWriteAccess();
  const parsed = cashTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid transaction data" };
  }

  const tx: CashTransaction = {
    id: crypto.randomUUID(),
    description: parsed.data.description,
    transaction_type: parsed.data.transaction_type,
    category: parsed.data.category,
    amount: parsed.data.amount,
    transaction_date: parsed.data.transaction_date,
    customer_id: parsed.data.customer_id || null,
    contract_id: parsed.data.contract_id || null,
    is_demo: false,
    created_at: new Date().toISOString(),
  };

  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => {
      const cash_transactions = [tx, ...db.cash_transactions];
      return {
        ...db,
        cash_transactions,
        revenue_records: tx.contract_id
          ? buildRevenueRecordsForContracts(db.contracts, cash_transactions)
          : db.revenue_records,
      };
    });
  } else {
    const { error } = await supabase.from("cash_transactions").insert(tx);
    if (error) return { ok: false, error: error.message };
    if (tx.contract_id) {
      await syncRevenueRecordsForContract(tx.contract_id);
    }
  }

  revalidateAll();
  return { ok: true, data: tx };
}

export async function updateCashTransactionAction(id: string, input: unknown) {
  await assertWriteAccess();
  const parsed = cashTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid transaction data" };
  }

  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => {
      const cash_transactions = db.cash_transactions.map((t) =>
        t.id === id
          ? {
              ...t,
              ...parsed.data,
              customer_id: parsed.data.customer_id || null,
              contract_id: parsed.data.contract_id || null,
            }
          : t
      );
      return {
        ...db,
        cash_transactions,
        revenue_records: buildRevenueRecordsForContracts(db.contracts, cash_transactions),
      };
    });
  } else {
    const { error } = await supabase
      .from("cash_transactions")
      .update({
        ...parsed.data,
        customer_id: parsed.data.customer_id || null,
        contract_id: parsed.data.contract_id || null,
      })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true };
}

export async function deleteCashTransactionAction(id: string) {
  await assertWriteAccess();
  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => {
      const cash_transactions = db.cash_transactions.filter((t) => t.id !== id);
      return {
        ...db,
        cash_transactions,
        revenue_records: buildRevenueRecordsForContracts(db.contracts, cash_transactions),
      };
    });
  } else {
    const { error } = await supabase.from("cash_transactions").delete().eq("id", id);
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true };
}

export async function createExpenseAction(input: unknown) {
  await assertWriteAccess();
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid expense data" };
  }

  const exp: Expense = {
    id: crypto.randomUUID(),
    description: parsed.data.description,
    category: parsed.data.category,
    cost_type: parsed.data.cost_type,
    amount: parsed.data.amount,
    expense_date: parsed.data.expense_date,
    is_demo: false,
    created_at: new Date().toISOString(),
  };

  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => ({
      ...db,
      expenses: [exp, ...db.expenses],
    }));
  } else {
    const { error } = await supabase.from("expenses").insert(exp);
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true, data: exp };
}

export async function updateBusinessSettingsAction(input: unknown) {
  await assertWriteAccess();
  const parsed = businessSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid settings" };
  }

  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    await mutateLocalDb((db) => ({
      ...db,
      business_settings: {
        ...db.business_settings,
        ...parsed.data,
        updated_at: new Date().toISOString(),
      },
    }));
  } else {
    const snapshot = await getDatabaseSnapshot();
    const { error } = await supabase
      .from("business_settings")
      .update({ ...parsed.data, updated_at: new Date().toISOString() })
      .eq("id", snapshot.business_settings.id);
    if (error) return { ok: false, error: error.message };
  }

  revalidateAll();
  return { ok: true };
}

export async function loadDemoDataAction() {
  await assertWriteAccess();
  const res = await loadDemoDatasetIntoStorage(false);
  revalidateAll();
  return { ok: true, ...res };
}

export async function resetDemoDataAction() {
  await assertWriteAccess();
  const res = await loadDemoDatasetIntoStorage(true);
  revalidateAll();
  return { ok: true, ...res };
}
