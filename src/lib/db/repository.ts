import fs from "node:fs/promises";
import path from "node:path";
import type {
  BusinessSettings,
  CashTransaction,
  Contract,
  Customer,
  DatabaseSnapshot,
  Expense,
  FinancialRecord,
  RevenueRecord,
} from "@/types/accounting";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { generateDeterministicDemoDataset } from "@/lib/seed/demo-data";
import { buildRevenueRecordsForContracts } from "@/lib/calculations/revenue";

const LOCAL_DB_DIR = path.join(process.cwd(), ".data");
const LOCAL_DB_PATH = path.join(LOCAL_DB_DIR, "rideshareev-db.json");

export type StorageMode = "supabase" | "local_persistent";

export function getStorageMode(): StorageMode {
  return isSupabaseConfigured() ? "supabase" : "local_persistent";
}

async function readLocalDb(): Promise<DatabaseSnapshot> {
  try {
    const raw = await fs.readFile(LOCAL_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as DatabaseSnapshot;
    if (!parsed || !Array.isArray(parsed.customers) || !parsed.business_settings) {
      throw new Error("Invalid local DB structure");
    }
    return parsed;
  } catch {
    const seeded = generateDeterministicDemoDataset();
    await writeLocalDb(seeded);
    return seeded;
  }
}

async function writeLocalDb(data: DatabaseSnapshot): Promise<void> {
  await fs.mkdir(LOCAL_DB_DIR, { recursive: true });
  await fs.writeFile(LOCAL_DB_PATH, JSON.stringify(data, null, 2), "utf-8");
}

function normalizeNumericFields(snapshot: DatabaseSnapshot): DatabaseSnapshot {
  return {
    customers: snapshot.customers,
    contracts: snapshot.contracts.map((c) => ({
      ...c,
      duration_months: Number(c.duration_months),
      transaction_price: Number(c.transaction_price),
      bike_ssp: Number(c.bike_ssp),
      subscription_ssp: Number(c.subscription_ssp),
      amount_received: Number(c.amount_received),
      refund_amount: Number(c.refund_amount ?? 0),
    })),
    revenue_records: snapshot.revenue_records.map((r) => ({
      ...r,
      opening_contract_liability: Number(r.opening_contract_liability),
      bike_revenue: Number(r.bike_revenue),
      subscription_revenue: Number(r.subscription_revenue),
      adjustments: Number(r.adjustments),
      closing_contract_liability: Number(r.closing_contract_liability),
    })),
    expenses: snapshot.expenses.map((e) => ({
      ...e,
      amount: Number(e.amount),
    })),
    cash_transactions: snapshot.cash_transactions.map((t) => ({
      ...t,
      amount: Number(t.amount),
    })),
    financial_records: snapshot.financial_records.map((f) => ({
      ...f,
      opening_cash: Number(f.opening_cash),
      closing_cash: Number(f.closing_cash),
      total_revenue: Number(f.total_revenue),
      total_expenses: Number(f.total_expenses),
      contribution: Number(f.contribution),
      break_even_subscribers: Number(f.break_even_subscribers),
      net_profit: Number(f.net_profit),
    })),
    business_settings: {
      ...snapshot.business_settings,
      opening_cash: Number(snapshot.business_settings.opening_cash),
      opening_ppe: Number(snapshot.business_settings.opening_ppe),
      opening_other_current_assets: Number(snapshot.business_settings.opening_other_current_assets),
      opening_share_capital: Number(snapshot.business_settings.opening_share_capital),
      opening_retained_earnings: Number(snapshot.business_settings.opening_retained_earnings),
      opening_loans: Number(snapshot.business_settings.opening_loans),
      depreciation_rate_pct: Number(snapshot.business_settings.depreciation_rate_pct),
      tax_rate_pct: Number(snapshot.business_settings.tax_rate_pct),
      interest_rate_pct: Number(snapshot.business_settings.interest_rate_pct),
      min_cash_alert_threshold: Number(snapshot.business_settings.min_cash_alert_threshold),
      default_bike_variable_cost: Number(snapshot.business_settings.default_bike_variable_cost),
      default_sub_variable_cost_per_month: Number(
        snapshot.business_settings.default_sub_variable_cost_per_month
      ),
    },
  };
}

export async function getDatabaseSnapshot(): Promise<DatabaseSnapshot> {
  const supabase = createSupabaseServerClient(false);
  if (!supabase) {
    return normalizeNumericFields(await readLocalDb());
  }

  const [custRes, conRes, revRes, expRes, cashRes, finRes, setRes] = await Promise.all([
    supabase.from("customers").select("*").order("customer_code", { ascending: true }),
    supabase.from("contracts").select("*").order("contract_code", { ascending: true }),
    supabase.from("revenue_records").select("*").order("period_month", { ascending: true }),
    supabase.from("expenses").select("*").order("expense_date", { ascending: false }),
    supabase.from("cash_transactions").select("*").order("transaction_date", { ascending: false }),
    supabase.from("financial_records").select("*").order("created_at", { ascending: false }),
    supabase.from("business_settings").select("*").limit(1).maybeSingle(),
  ]);

  if (custRes.error || conRes.error || expRes.error || cashRes.error) {
    throw new Error(
      custRes.error?.message ||
        conRes.error?.message ||
        expRes.error?.message ||
        cashRes.error?.message ||
        "Failed to query Supabase"
    );
  }

  const fallbackDefaults = generateDeterministicDemoDataset().business_settings;

  const snapshot: DatabaseSnapshot = {
    customers: (custRes.data as Customer[]) ?? [],
    contracts: (conRes.data as Contract[]) ?? [],
    revenue_records: (revRes.data as RevenueRecord[]) ?? [],
    expenses: (expRes.data as Expense[]) ?? [],
    cash_transactions: (cashRes.data as CashTransaction[]) ?? [],
    financial_records: (finRes.data as FinancialRecord[]) ?? [],
    business_settings: (setRes.data as BusinessSettings | null) ?? fallbackDefaults,
  };

  // Auto-seed Supabase once if completely empty
  if (snapshot.customers.length === 0 && snapshot.contracts.length === 0) {
    await loadDemoDatasetIntoStorage(false);
    return getDatabaseSnapshot();
  }

  return normalizeNumericFields(snapshot);
}

export async function syncRevenueRecordsForContract(contractId: string): Promise<void> {
  const supabase = createSupabaseServerClient(true);
  if (!supabase) {
    const db = await readLocalDb();
    const contract = db.contracts.find((c) => c.id === contractId);
    db.revenue_records = db.revenue_records.filter((r) => r.contract_id !== contractId);
    if (contract) {
      const newRecords = buildRevenueRecordsForContracts([contract], db.cash_transactions);
      db.revenue_records.push(...newRecords);
    }
    await writeLocalDb(db);
    return;
  }

  const [{ data: contract }, { data: txs }] = await Promise.all([
    supabase.from("contracts").select("*").eq("id", contractId).maybeSingle(),
    supabase.from("cash_transactions").select("*").eq("contract_id", contractId),
  ]);

  await supabase.from("revenue_records").delete().eq("contract_id", contractId);

  if (contract) {
    const rows = buildRevenueRecordsForContracts(
      [contract as Contract],
      (txs as CashTransaction[]) ?? []
    );
    if (rows.length > 0) {
      const insertPayload = rows.map((r) => ({
        contract_id: r.contract_id,
        period_month: r.period_month,
        opening_contract_liability: r.opening_contract_liability,
        bike_revenue: r.bike_revenue,
        subscription_revenue: r.subscription_revenue,
        adjustments: r.adjustments,
        closing_contract_liability: r.closing_contract_liability,
      }));
      const { error } = await supabase.from("revenue_records").insert(insertPayload);
      if (error) throw new Error(error.message);
    }
  }
}

export async function loadDemoDatasetIntoStorage(resetAllDemo: boolean): Promise<{
  insertedCustomers: number;
  insertedContracts: number;
}> {
  const demo = generateDeterministicDemoDataset();
  const supabase = createSupabaseServerClient(true);

  if (!supabase) {
    const current = await readLocalDb();
    if (resetAllDemo) {
      const customCustomers = current.customers.filter((c) => !c.is_demo);
      const customContracts = current.contracts.filter((c) => !c.is_demo);
      const customExpenses = current.expenses.filter((e) => !e.is_demo);
      const customCash = current.cash_transactions.filter((t) => !t.is_demo);
      const mergedContracts = [...demo.contracts, ...customContracts];
      const mergedCash = [...demo.cash_transactions, ...customCash];
      const mergedRevenue = buildRevenueRecordsForContracts(mergedContracts, mergedCash);

      await writeLocalDb({
        customers: [...demo.customers, ...customCustomers],
        contracts: mergedContracts,
        revenue_records: mergedRevenue,
        expenses: [...demo.expenses, ...customExpenses],
        cash_transactions: mergedCash,
        financial_records: demo.financial_records,
        business_settings: demo.business_settings,
      });
      return {
        insertedCustomers: demo.customers.length,
        insertedContracts: demo.contracts.length,
      };
    }

    // Safe non-duplicating insert
    const existingCustCodes = new Set(current.customers.map((c) => c.customer_code));
    const existingConCodes = new Set(current.contracts.map((c) => c.contract_code));
    const newCustomers = demo.customers.filter((c) => !existingCustCodes.has(c.customer_code));
    const newContracts = demo.contracts.filter((c) => !existingConCodes.has(c.contract_code));

    const existingExpIds = new Set(current.expenses.map((e) => e.id));
    const newExpenses = demo.expenses.filter((e) => !existingExpIds.has(e.id));

    const existingCashIds = new Set(current.cash_transactions.map((t) => t.id));
    const newCash = demo.cash_transactions.filter((t) => !existingCashIds.has(t.id));

    const allContracts = [...current.contracts, ...newContracts];
    const allCash = [...current.cash_transactions, ...newCash];

    await writeLocalDb({
      customers: [...current.customers, ...newCustomers],
      contracts: allContracts,
      revenue_records: buildRevenueRecordsForContracts(allContracts, allCash),
      expenses: [...current.expenses, ...newExpenses],
      cash_transactions: allCash,
      financial_records:
        current.financial_records.length > 0 ? current.financial_records : demo.financial_records,
      business_settings: current.business_settings ?? demo.business_settings,
    });
    return {
      insertedCustomers: newCustomers.length,
      insertedContracts: newContracts.length,
    };
  }

  // Supabase persistence
  if (resetAllDemo) {
    await supabase.from("cash_transactions").delete().eq("is_demo", true);
    await supabase.from("expenses").delete().eq("is_demo", true);
    await supabase.from("contracts").delete().eq("is_demo", true);
    await supabase.from("customers").delete().eq("is_demo", true);
  }

  await supabase.from("business_settings").upsert(demo.business_settings, {
    onConflict: "financial_year",
  });
  await supabase.from("customers").upsert(demo.customers, {
    onConflict: "customer_code",
    ignoreDuplicates: !resetAllDemo,
  });
  await supabase.from("contracts").upsert(demo.contracts, {
    onConflict: "contract_code",
    ignoreDuplicates: !resetAllDemo,
  });
  await supabase.from("expenses").upsert(demo.expenses, {
    onConflict: "id",
    ignoreDuplicates: !resetAllDemo,
  });
  await supabase.from("cash_transactions").upsert(demo.cash_transactions, {
    onConflict: "id",
    ignoreDuplicates: !resetAllDemo,
  });

  // Refresh revenue records for demo contracts
  for (const c of demo.contracts) {
    await syncRevenueRecordsForContract(c.id);
  }
  await supabase.from("financial_records").upsert(demo.financial_records, {
    onConflict: "financial_period",
  });

  return {
    insertedCustomers: demo.customers.length,
    insertedContracts: demo.contracts.length,
  };
}

export async function mutateLocalDb(
  updater: (db: DatabaseSnapshot) => DatabaseSnapshot | Promise<DatabaseSnapshot>
): Promise<DatabaseSnapshot> {
  const current = await readLocalDb();
  const next = await updater(current);
  await writeLocalDb(next);
  return next;
}
