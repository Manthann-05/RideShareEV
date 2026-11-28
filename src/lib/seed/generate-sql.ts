import { generateDeterministicDemoDataset } from "./demo-data";

function sqlStr(val: string | null | undefined): string {
  if (val === null || val === undefined) return "NULL";
  return `'${val.replace(/'/g, "''")}'`;
}

export function generateSeedSql(): string {
  const d = generateDeterministicDemoDataset();
  const lines: string[] = [
    "-- RideShareEV Deterministic Simulated Demo Seed",
    "-- 30 customers, 30 contracts (24 active, 3 cancelled, 3 completed), 12-month revenue schedules, 48+ expenses, 60+ cash transactions",
    "",
    "BEGIN;",
    "",
    "-- 1. Business Settings",
    `INSERT INTO public.business_settings (id, financial_year, opening_cash, opening_ppe, opening_other_current_assets, opening_share_capital, opening_retained_earnings, opening_loans, depreciation_rate_pct, tax_rate_pct, interest_rate_pct, min_cash_alert_threshold, default_bike_variable_cost, default_sub_variable_cost_per_month, demo_mode, updated_at) VALUES (${sqlStr(d.business_settings.id)}, ${sqlStr(d.business_settings.financial_year)}, ${d.business_settings.opening_cash}, ${d.business_settings.opening_ppe}, ${d.business_settings.opening_other_current_assets}, ${d.business_settings.opening_share_capital}, ${d.business_settings.opening_retained_earnings}, ${d.business_settings.opening_loans}, ${d.business_settings.depreciation_rate_pct}, ${d.business_settings.tax_rate_pct}, ${d.business_settings.interest_rate_pct}, ${d.business_settings.min_cash_alert_threshold}, ${d.business_settings.default_bike_variable_cost}, ${d.business_settings.default_sub_variable_cost_per_month}, ${d.business_settings.demo_mode}, ${sqlStr(d.business_settings.updated_at)}) ON CONFLICT (financial_year) DO NOTHING;`,
    "",
    "-- 2. Customers (30)",
  ];

  for (const c of d.customers) {
    lines.push(
      `INSERT INTO public.customers (id, customer_code, full_name, email, phone, status, is_demo, created_at) VALUES (${sqlStr(c.id)}, ${sqlStr(c.customer_code)}, ${sqlStr(c.full_name)}, ${sqlStr(c.email)}, ${sqlStr(c.phone)}, ${sqlStr(c.status)}, TRUE, ${sqlStr(c.created_at)}) ON CONFLICT (customer_code) DO NOTHING;`
    );
  }

  lines.push("", "-- 3. Contracts (30)");
  for (const c of d.contracts) {
    lines.push(
      `INSERT INTO public.contracts (id, contract_code, customer_id, bike_model, start_date, end_date, duration_months, transaction_price, bike_ssp, subscription_ssp, amount_received, delivery_date, status, refund_policy, cancelled_at, cancellation_reason, refund_amount, is_demo, created_at, updated_at) VALUES (${sqlStr(c.id)}, ${sqlStr(c.contract_code)}, ${sqlStr(c.customer_id)}, ${sqlStr(c.bike_model)}, ${sqlStr(c.start_date)}, ${sqlStr(c.end_date)}, ${c.duration_months}, ${c.transaction_price}, ${c.bike_ssp}, ${c.subscription_ssp}, ${c.amount_received}, ${sqlStr(c.delivery_date)}, ${sqlStr(c.status)}, ${sqlStr(c.refund_policy)}, ${sqlStr(c.cancelled_at)}, ${sqlStr(c.cancellation_reason)}, ${c.refund_amount}, TRUE, ${sqlStr(c.created_at)}, ${sqlStr(c.updated_at)}) ON CONFLICT (contract_code) DO NOTHING;`
    );
  }

  lines.push("", "-- 4. Revenue Records (Ind AS 115 Monthly Schedule)");
  for (const r of d.revenue_records) {
    lines.push(
      `INSERT INTO public.revenue_records (contract_id, period_month, opening_contract_liability, bike_revenue, subscription_revenue, adjustments, closing_contract_liability, created_at) VALUES (${sqlStr(r.contract_id)}, ${sqlStr(r.period_month)}, ${r.opening_contract_liability}, ${r.bike_revenue}, ${r.subscription_revenue}, ${r.adjustments}, ${r.closing_contract_liability}, ${sqlStr(r.created_at)}) ON CONFLICT (contract_id, period_month) DO NOTHING;`
    );
  }

  lines.push("", "-- 5. Expenses");
  for (const e of d.expenses) {
    lines.push(
      `INSERT INTO public.expenses (id, description, category, cost_type, amount, expense_date, is_demo, created_at) VALUES (${sqlStr(e.id)}, ${sqlStr(e.description)}, ${sqlStr(e.category)}, ${sqlStr(e.cost_type)}, ${e.amount}, ${sqlStr(e.expense_date)}, TRUE, ${sqlStr(e.created_at)}) ON CONFLICT (id) DO NOTHING;`
    );
  }

  lines.push("", "-- 6. Cash Transactions");
  for (const t of d.cash_transactions) {
    lines.push(
      `INSERT INTO public.cash_transactions (id, description, transaction_type, category, amount, transaction_date, customer_id, contract_id, is_demo, created_at) VALUES (${sqlStr(t.id)}, ${sqlStr(t.description)}, ${sqlStr(t.transaction_type)}, ${sqlStr(t.category)}, ${t.amount}, ${sqlStr(t.transaction_date)}, ${sqlStr(t.customer_id)}, ${sqlStr(t.contract_id)}, TRUE, ${sqlStr(t.created_at)}) ON CONFLICT (id) DO NOTHING;`
    );
  }

  lines.push("", "-- 7. Financial Summary Records");
  for (const f of d.financial_records) {
    lines.push(
      `INSERT INTO public.financial_records (id, financial_period, opening_cash, closing_cash, total_revenue, total_expenses, contribution, break_even_subscribers, net_profit, created_at) VALUES (${sqlStr(f.id)}, ${sqlStr(f.financial_period)}, ${f.opening_cash}, ${f.closing_cash}, ${f.total_revenue}, ${f.total_expenses}, ${f.contribution}, ${f.break_even_subscribers}, ${f.net_profit}, ${sqlStr(f.created_at)}) ON CONFLICT (financial_period) DO NOTHING;`
    );
  }

  lines.push("", "COMMIT;", "");
  return lines.join("\n");
}
