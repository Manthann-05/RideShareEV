-- RideShareEV Initial Database Schema (Supabase PostgreSQL)
-- Covers: customers, contracts, revenue_records, expenses, cash_transactions, financial_records, business_settings

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Customers
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'churned')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Contracts
CREATE TABLE IF NOT EXISTS public.contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_code TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  bike_model TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  duration_months INTEGER NOT NULL CHECK (duration_months > 0 AND duration_months <= 60),
  transaction_price NUMERIC(14, 2) NOT NULL CHECK (transaction_price > 0),
  bike_ssp NUMERIC(14, 2) NOT NULL CHECK (bike_ssp >= 0),
  subscription_ssp NUMERIC(14, 2) NOT NULL CHECK (subscription_ssp >= 0),
  amount_received NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount_received >= 0),
  delivery_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
  refund_policy TEXT NOT NULL DEFAULT 'pro_rata_refund' CHECK (refund_policy IN ('pro_rata_refund', 'partial_refund_fee', 'no_refund')),
  cancelled_at DATE,
  cancellation_reason TEXT,
  refund_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_ssp_positive CHECK ((bike_ssp + subscription_ssp) > 0)
);

-- 3. Ind AS 115 Revenue Records (Monthly Schedule)
CREATE TABLE IF NOT EXISTS public.revenue_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL CHECK (period_month ~ '^\d{4}-\d{2}$'),
  opening_contract_liability NUMERIC(14, 2) NOT NULL DEFAULT 0,
  bike_revenue NUMERIC(14, 2) NOT NULL DEFAULT 0,
  subscription_revenue NUMERIC(14, 2) NOT NULL DEFAULT 0,
  adjustments NUMERIC(14, 2) NOT NULL DEFAULT 0,
  closing_contract_liability NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (contract_id, period_month)
);

-- 4. Expenses (Cost Accounting: Fixed & Variable)
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'bike_procurement', 'battery_maintenance', 'payment_processing',
    'salaries', 'rent_facility', 'marketing', 'insurance_compliance', 'software_ops', 'other'
  )),
  cost_type TEXT NOT NULL CHECK (cost_type IN ('fixed', 'variable')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Cash Transactions (Cash Budget)
CREATE TABLE IF NOT EXISTS public.cash_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  description TEXT NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('receipt', 'payment')),
  category TEXT NOT NULL CHECK (category IN (
    'customer_advance', 'subscription_collection', 'other_receipt',
    'operating_expense', 'salaries', 'maintenance', 'marketing',
    'equipment_purchase', 'refund', 'loan_repayment', 'other_payment'
  )),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  transaction_date DATE NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Financial Records (Periodic Snapshots)
CREATE TABLE IF NOT EXISTS public.financial_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  financial_period TEXT NOT NULL UNIQUE,
  opening_cash NUMERIC(14, 2) NOT NULL DEFAULT 0,
  closing_cash NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_revenue NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_expenses NUMERIC(14, 2) NOT NULL DEFAULT 0,
  contribution NUMERIC(14, 2) NOT NULL DEFAULT 0,
  break_even_subscribers INTEGER NOT NULL DEFAULT 0,
  net_profit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Business Opening Balances & Accounting Parameters
CREATE TABLE IF NOT EXISTS public.business_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  financial_year TEXT NOT NULL UNIQUE,
  opening_cash NUMERIC(14, 2) NOT NULL DEFAULT 500000,
  opening_ppe NUMERIC(14, 2) NOT NULL DEFAULT 1500000,
  opening_other_current_assets NUMERIC(14, 2) NOT NULL DEFAULT 100000,
  opening_share_capital NUMERIC(14, 2) NOT NULL DEFAULT 1600000,
  opening_retained_earnings NUMERIC(14, 2) NOT NULL DEFAULT 0,
  opening_loans NUMERIC(14, 2) NOT NULL DEFAULT 500000,
  depreciation_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 20,
  tax_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 25,
  interest_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 10,
  min_cash_alert_threshold NUMERIC(14, 2) NOT NULL DEFAULT 150000,
  default_bike_variable_cost NUMERIC(14, 2) NOT NULL DEFAULT 18000,
  default_sub_variable_cost_per_month NUMERIC(14, 2) NOT NULL DEFAULT 420,
  demo_mode BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_contracts_customer ON public.contracts(customer_id);
CREATE INDEX IF NOT EXISTS idx_contracts_status ON public.contracts(status);
CREATE INDEX IF NOT EXISTS idx_revenue_contract ON public.revenue_records(contract_id);
CREATE INDEX IF NOT EXISTS idx_revenue_month ON public.revenue_records(period_month);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_cash_tx_date ON public.cash_transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_cash_tx_contract ON public.cash_transactions(contract_id);

-- Row Level Security (Professor/Demo Read-Only Public SELECT, Protected Writes via Service Role)
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revenue_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;

-- Public read access for demonstration & professor review
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'customers', 'contracts', 'revenue_records', 'expenses',
    'cash_transactions', 'financial_records', 'business_settings'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Allow public read access" ON public.%I;', tbl);
    EXECUTE format('CREATE POLICY "Allow public read access" ON public.%I FOR SELECT USING (true);', tbl);
  END LOOP;
END $$;
