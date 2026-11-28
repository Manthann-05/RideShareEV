import { z } from "zod";
import { FINANCIAL_YEAR } from "@/lib/financial-year";

export const customerSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z
    .string()
    .trim()
    .min(10, "Phone number must be at least 10 digits")
    .max(20, "Phone number is too long"),
  status: z.enum(["active", "inactive", "churned"]).default("active"),
});

export const contractSchema = z
  .object({
    customer_id: z.string().min(1, "Please select a customer"),
    bike_model: z.string().trim().min(2, "Please select or enter an E-bike model"),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid start date required"),
    duration_months: z.coerce
      .number()
      .int()
      .min(1, "Duration must be at least 1 month")
      .max(60, "Duration cannot exceed 60 months"),
    transaction_price: z.coerce
      .number()
      .positive("Transaction price must be greater than ₹0"),
    bike_ssp: z.coerce
      .number()
      .nonnegative("E-bike SSP cannot be negative"),
    subscription_ssp: z.coerce
      .number()
      .nonnegative("Subscription SSP cannot be negative"),
    amount_received: z.coerce
      .number()
      .nonnegative("Amount received cannot be negative")
      .default(0),
    delivery_date: z.string().optional().nullable(),
    status: z.enum(["draft", "active", "completed", "cancelled"]).default("active"),
    refund_policy: z
      .enum(["pro_rata_refund", "partial_refund_fee", "no_refund"])
      .default("pro_rata_refund"),
  })
  .refine((data) => data.bike_ssp + data.subscription_ssp > 0, {
    message: "Total Standalone Selling Price (E-bike SSP + Subscription SSP) must be greater than ₹0",
    path: ["bike_ssp"],
  })
  .refine((data) => data.amount_received <= data.transaction_price * 1.5, {
    message: "Amount received looks unusually high relative to transaction price",
    path: ["amount_received"],
  });

export const cancellationSchema = z.object({
  contract_id: z.string().min(1),
  cancelled_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid cancellation date required"),
  cancellation_reason: z.string().trim().min(3, "Provide a cancellation reason").max(250),
  refund_policy: z.enum(["pro_rata_refund", "partial_refund_fee", "no_refund"]),
  custom_refund_amount: z.coerce.number().nonnegative().optional(),
});

export const expenseSchema = z.object({
  description: z.string().trim().min(2, "Description is required").max(200),
  category: z.enum([
    "bike_procurement",
    "battery_maintenance",
    "payment_processing",
    "salaries",
    "rent_facility",
    "marketing",
    "insurance_compliance",
    "software_ops",
    "other",
  ]),
  cost_type: z.enum(["fixed", "variable"]),
  amount: z.coerce.number().positive("Amount must be greater than ₹0"),
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid expense date required"),
});

export const cashTransactionSchema = z.object({
  description: z.string().trim().min(2, "Description is required").max(200),
  transaction_type: z.enum(["receipt", "payment"]),
  category: z.enum([
    "customer_advance",
    "subscription_collection",
    "other_receipt",
    "operating_expense",
    "salaries",
    "maintenance",
    "marketing",
    "equipment_purchase",
    "refund",
    "loan_repayment",
    "other_payment",
  ]),
  amount: z.coerce.number().positive("Amount must be greater than ₹0"),
  transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid date required"),
  customer_id: z.string().nullable().optional(),
  contract_id: z.string().nullable().optional(),
});

export const businessSettingsSchema = z.object({
  financial_year: z.literal(FINANCIAL_YEAR),
  opening_cash: z.coerce.number().nonnegative(),
  opening_ppe: z.coerce.number().nonnegative(),
  opening_other_current_assets: z.coerce.number().nonnegative(),
  opening_share_capital: z.coerce.number().nonnegative(),
  opening_retained_earnings: z.coerce.number(),
  opening_loans: z.coerce.number().nonnegative(),
  depreciation_rate_pct: z.coerce.number().min(0).max(100),
  tax_rate_pct: z.coerce.number().min(0).max(100),
  interest_rate_pct: z.coerce.number().min(0).max(100),
  min_cash_alert_threshold: z.coerce.number().nonnegative(),
});
