export type CustomerStatus = "active" | "inactive" | "churned";

export type ContractStatus = "draft" | "active" | "completed" | "cancelled";

export type RefundPolicy =
  | "pro_rata_refund"
  | "partial_refund_fee"
  | "no_refund";

export type CostType = "fixed" | "variable";

export type ExpenseCategory =
  | "bike_procurement"
  | "battery_maintenance"
  | "payment_processing"
  | "salaries"
  | "rent_facility"
  | "marketing"
  | "insurance_compliance"
  | "software_ops"
  | "other";

export type CashTransactionType = "receipt" | "payment";

export type CashCategory =
  | "customer_advance"
  | "subscription_collection"
  | "other_receipt"
  | "operating_expense"
  | "salaries"
  | "maintenance"
  | "marketing"
  | "equipment_purchase"
  | "refund"
  | "loan_repayment"
  | "other_payment";

export interface Customer {
  id: string;
  customer_code: string;
  full_name: string;
  email: string;
  phone: string;
  status: CustomerStatus;
  is_demo?: boolean;
  created_at: string;
}

export interface Contract {
  id: string;
  contract_code: string;
  customer_id: string;
  bike_model: string;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  duration_months: number;
  transaction_price: number;
  bike_ssp: number;
  subscription_ssp: number;
  amount_received: number;
  delivery_date: string | null;
  status: ContractStatus;
  refund_policy: RefundPolicy;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  refund_amount: number;
  is_demo?: boolean;
  created_at: string;
  updated_at: string;
}

export interface RevenueRecord {
  id: string;
  contract_id: string;
  period_month: string; // YYYY-MM
  opening_contract_liability: number;
  bike_revenue: number;
  subscription_revenue: number;
  adjustments: number;
  closing_contract_liability: number;
  created_at: string;
}

export interface Expense {
  id: string;
  description: string;
  category: ExpenseCategory;
  cost_type: CostType;
  amount: number;
  expense_date: string; // YYYY-MM-DD
  is_demo?: boolean;
  created_at: string;
}

export interface CashTransaction {
  id: string;
  description: string;
  transaction_type: CashTransactionType;
  category: CashCategory;
  amount: number;
  transaction_date: string; // YYYY-MM-DD
  customer_id: string | null;
  contract_id: string | null;
  is_demo?: boolean;
  created_at: string;
}

export interface FinancialRecord {
  id: string;
  financial_period: string; // e.g., FY 2026-27 or 2026-04
  opening_cash: number;
  closing_cash: number;
  total_revenue: number;
  total_expenses: number;
  contribution: number;
  break_even_subscribers: number;
  net_profit: number;
  created_at: string;
}

export interface BusinessSettings {
  id: string;
  financial_year: string; // e.g., "FY 2026-27"
  opening_cash: number;
  opening_ppe: number;
  opening_other_current_assets: number;
  opening_share_capital: number;
  opening_retained_earnings: number;
  opening_loans: number;
  depreciation_rate_pct: number;
  tax_rate_pct: number;
  interest_rate_pct: number;
  min_cash_alert_threshold: number;
  default_bike_variable_cost: number;
  default_sub_variable_cost_per_month: number;
  demo_mode: boolean;
  updated_at: string;
}

export interface DatabaseSnapshot {
  customers: Customer[];
  contracts: Contract[];
  revenue_records: RevenueRecord[];
  expenses: Expense[];
  cash_transactions: CashTransaction[];
  financial_records: FinancialRecord[];
  business_settings: BusinessSettings;
}
