import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  allocateTransactionPrice,
  buildRevenueRecordsForContracts,
  calculateCancellationSettlement,
  generateContractRevenueSchedule,
} from "../revenue";
import { calculateContribution } from "../contribution";
import { calculateBreakEven } from "../break-even";
import { buildCashBudget, calculateSimpleCashBalance } from "../cash-budget";
import { generateFinancialStatements } from "../financial-statements";
import { runAccountingVerification } from "../verification";
import { businessSettingsSchema, customerSchema, contractSchema } from "../../validation/schemas";
import { generateDeterministicDemoDataset } from "../../seed/demo-data";
import { generateSeedSql } from "../../seed/generate-sql";
import { getFinancialYearMonths } from "../../utils/format";
import { FINANCIAL_YEAR } from "../../financial-year";
import type { BusinessSettings, CashTransaction, Contract, Expense } from "@/types/accounting";

describe("Ind AS 115 Revenue Allocation & Recognition", () => {
  it("keeps the application financial year fixed to FY 2026-27", () => {
    const demo = generateDeterministicDemoDataset();
    const settings = { ...demo.business_settings, financial_year: FINANCIAL_YEAR };

    expect(getFinancialYearMonths(FINANCIAL_YEAR)).toHaveLength(12);
    expect(businessSettingsSchema.safeParse(settings).success).toBe(true);
    expect(
      businessSettingsSchema.safeParse({ ...settings, financial_year: "FY 2025-26" }).success
    ).toBe(false);
    expect(
      businessSettingsSchema.safeParse({ ...settings, financial_year: "FY 2027-28" }).success
    ).toBe(false);
  });

  it("allocates ₹36,000 across E-bike (₹30,000 SSP) and Subscription (₹12,000 SSP)", () => {
    const res = allocateTransactionPrice(36000, 30000, 12000);
    expect(res.totalSsp).toBe(42000);
    expect(res.bikeAllocation).toBe(25714.29);
    expect(res.subscriptionAllocation).toBe(10285.71);
    expect(res.totalAllocated).toBe(36000);
    expect(res.isReconciled).toBe(true);
  });

  it("rejects negative or zero transaction amounts and invalid SSPs", () => {
    expect(() => allocateTransactionPrice(0, 30000, 12000)).toThrow();
    expect(() => allocateTransactionPrice(-5000, 30000, 12000)).toThrow();
    expect(() => allocateTransactionPrice(36000, -100, 12000)).toThrow();
    expect(() => allocateTransactionPrice(36000, 0, 0)).toThrow();
  });

  it("generates 12-month revenue schedule and reconciles contract liability for full upfront payment", () => {
    const contract: Contract = {
      id: "c-1",
      contract_code: "CON-001",
      customer_id: "cust-1",
      bike_model: "VoltX Pro",
      start_date: "2026-04-01",
      end_date: "2027-03-31",
      duration_months: 12,
      transaction_price: 36000,
      bike_ssp: 30000,
      subscription_ssp: 12000,
      amount_received: 36000,
      delivery_date: "2026-04-05",
      status: "active",
      refund_policy: "pro_rata_refund",
      cancelled_at: null,
      cancellation_reason: null,
      refund_amount: 0,
      created_at: "2026-04-01T00:00:00Z",
      updated_at: "2026-04-01T00:00:00Z",
    };

    const schedule = generateContractRevenueSchedule(contract);
    expect(schedule).toHaveLength(12);
    expect(schedule[0].bikeRevenue).toBe(25714.29);
    const totalSub = schedule.reduce((s, r) => s + r.subscriptionRevenue, 0);
    expect(Number(totalSub.toFixed(2))).toBe(10285.71);
    expect(schedule[11].closingContractLiability).toBe(0);
  });

  it("handles Month-7 cancellation with pro-rata refund and halts future recognition", () => {
    const contract: Contract = {
      id: "c-cancel",
      contract_code: "CON-002",
      customer_id: "cust-2",
      bike_model: "VoltX Pro",
      start_date: "2026-04-01",
      end_date: "2027-03-31",
      duration_months: 12,
      transaction_price: 36000,
      bike_ssp: 30000,
      subscription_ssp: 12000,
      amount_received: 36000,
      delivery_date: "2026-04-03",
      status: "cancelled",
      refund_policy: "pro_rata_refund",
      cancelled_at: "2026-10-15", // Month 7 (Oct 2026) -> 6 months elapsed (Apr..Sep)
      cancellation_reason: "Relocated",
      refund_amount: 5142.87,
      created_at: "2026-04-01T00:00:00Z",
      updated_at: "2026-10-15T00:00:00Z",
    };

    const settlement = calculateCancellationSettlement(contract, "2026-10-15", "pro_rata_refund");
    expect(settlement.monthsRecognised).toBe(6);
    expect(settlement.monthsRemaining).toBe(6);
    expect(settlement.refundAmount).toBe(5142.87);

    const schedule = generateContractRevenueSchedule(contract);
    // Month 7 (index 6) and beyond should have 0 subscription revenue
    expect(schedule[6].subscriptionRevenue).toBe(0);
    expect(schedule[11].subscriptionRevenue).toBe(0);
    expect(schedule[11].closingContractLiability).toBe(0);
  });

  it("handles partial payment by tracking Trade Receivable (Contract Asset) when recognised > collected", () => {
    const contract: Contract = {
      id: "c-partial",
      contract_code: "CON-003",
      customer_id: "cust-3",
      bike_model: "EcoCity S1",
      start_date: "2026-04-01",
      end_date: "2027-03-31",
      duration_months: 12,
      transaction_price: 36000,
      bike_ssp: 30000,
      subscription_ssp: 12000,
      amount_received: 18000,
      delivery_date: "2026-04-02",
      status: "active",
      refund_policy: "partial_refund_fee",
      cancelled_at: null,
      cancellation_reason: null,
      refund_amount: 0,
      created_at: "2026-04-01T00:00:00Z",
      updated_at: "2026-04-01T00:00:00Z",
    };

    const schedule = generateContractRevenueSchedule(contract);
    expect(schedule[0].closingContractLiability).toBe(0);
    expect(schedule[0].closingContractAsset).toBeGreaterThan(0);
  });
});

describe("Contribution & Break-Even Analysis", () => {
  it("computes exact BEP metrics for Selling Price ₹1,500, Variable Cost ₹500, Fixed Cost ₹2,00,000, Subs 300", () => {
    const res = calculateBreakEven({
      sellingPricePerMonth: 1500,
      variableCostPerSubscriber: 500,
      fixedMonthlyExpenses: 200000,
      activeSubscribers: 300,
      targetProfit: 100000,
    });

    expect(res.contributionPerSubscriber).toBe(1000);
    expect(res.pvRatioPct).toBe(66.67);
    expect(res.breakEvenSubscribers).toBe(200);
    expect(res.marginOfSafetySubscribers).toBe(100);
    expect(res.operatingProfit).toBe(100000);
    expect(res.targetProfitSubscribers).toBe(300);
  });

  it("handles zero contribution safely without dividing by zero", () => {
    const res = calculateBreakEven({
      sellingPricePerMonth: 500,
      variableCostPerSubscriber: 500,
      fixedMonthlyExpenses: 200000,
      activeSubscribers: 100,
    });
    expect(res.contributionPerSubscriber).toBe(0);
    expect(res.breakEvenSubscribers).toBeNull();
    expect(res.isContributionPositive).toBe(false);
  });

  it("rejects negative inputs in contribution calculation", () => {
    expect(() =>
      calculateContribution({
        sellingPricePerMonth: -100,
        variableCostPerSubscriber: 500,
        fixedMonthlyExpenses: 200000,
        activeSubscribers: 100,
      })
    ).toThrow();
  });
});

describe("Cash Budget & Financial Statements", () => {
  it("computes closing cash ₹6,00,000 from Opening ₹5,00,000 + Receipts ₹2,00,000 − Payments ₹1,00,000", () => {
    expect(calculateSimpleCashBalance(500000, 200000, 100000)).toBe(600000);
  });

  it("balances Balance Sheet Assets = Equity + Liabilities naturally from transactions", () => {
    const settings: BusinessSettings = {
      id: "s-1",
      financial_year: "FY 2026-27",
      opening_cash: 500000,
      opening_ppe: 1500000,
      opening_other_current_assets: 100000,
      opening_share_capital: 1600000,
      opening_retained_earnings: 0,
      opening_loans: 500000,
      depreciation_rate_pct: 20,
      tax_rate_pct: 25,
      interest_rate_pct: 10,
      min_cash_alert_threshold: 100000,
      default_bike_variable_cost: 18000,
      default_sub_variable_cost_per_month: 450,
      demo_mode: true,
      updated_at: "2026-04-01T00:00:00Z",
    };

    const contracts: Contract[] = [
      {
        id: "c-1",
        contract_code: "CON-001",
        customer_id: "cust-1",
        bike_model: "VoltX Pro",
        start_date: "2026-04-01",
        end_date: "2027-03-31",
        duration_months: 12,
        transaction_price: 36000,
        bike_ssp: 30000,
        subscription_ssp: 12000,
        amount_received: 36000,
        delivery_date: "2026-04-05",
        status: "active",
        refund_policy: "pro_rata_refund",
        cancelled_at: null,
        cancellation_reason: null,
        refund_amount: 0,
        created_at: "2026-04-01T00:00:00Z",
        updated_at: "2026-04-01T00:00:00Z",
      },
    ];

    const cashTransactions: CashTransaction[] = [
      {
        id: "tx-1",
        description: "Upfront collection CON-001",
        transaction_type: "receipt",
        category: "customer_advance",
        amount: 36000,
        transaction_date: "2026-04-01",
        customer_id: "cust-1",
        contract_id: "c-1",
        created_at: "2026-04-01T00:00:00Z",
      },
      {
        id: "tx-2",
        description: "Bike procurement payment",
        transaction_type: "payment",
        category: "operating_expense",
        amount: 18000,
        transaction_date: "2026-04-03",
        customer_id: null,
        contract_id: null,
        created_at: "2026-04-03T00:00:00Z",
      },
      {
        id: "tx-3",
        description: "Loan repayment",
        transaction_type: "payment",
        category: "loan_repayment",
        amount: 10000,
        transaction_date: "2026-05-01",
        customer_id: null,
        contract_id: null,
        created_at: "2026-05-01T00:00:00Z",
      },
    ];

    const expenses: Expense[] = [
      {
        id: "exp-1",
        description: "Bike COGS",
        category: "bike_procurement",
        cost_type: "variable",
        amount: 18000,
        expense_date: "2026-04-03",
        created_at: "2026-04-03T00:00:00Z",
      },
      {
        id: "exp-2",
        description: "Fixed salaries",
        category: "salaries",
        cost_type: "fixed",
        amount: 25000,
        expense_date: "2026-04-30",
        created_at: "2026-04-30T00:00:00Z",
      },
    ];

    const months = ["2026-04", "2026-05", "2026-06"];
    const revRecords = buildRevenueRecordsForContracts(contracts, cashTransactions);
    const statements = generateFinancialStatements({
      contracts,
      revenueRecords: revRecords,
      expenses,
      cashTransactions,
      settings,
      periodMonths: months,
    });

    expect(statements.annualBalanceSheet.isBalanced).toBe(true);
    expect(Math.abs(statements.annualBalanceSheet.balanceDifference)).toBeLessThanOrEqual(0.01);

    const budget = buildCashBudget(settings.opening_cash, cashTransactions, months);
    expect(budget.monthlyRows[1].openingCash).toBe(budget.monthlyRows[0].closingCash);

    const checks = runAccountingVerification(
      {
        customers: [],
        contracts,
        revenue_records: revRecords,
        expenses,
        cash_transactions: cashTransactions,
        financial_records: [],
        business_settings: settings,
      },
      months
    );
    expect(checks.find((c) => c.number === 7)?.status).toBe("verified");
    expect(checks.find((c) => c.number === 1)?.status).toBe("verified");
  });

  it("validates Zod input schemas against missing or invalid fields", () => {
    expect(customerSchema.safeParse({ full_name: "A", email: "bad", phone: "123" }).success).toBe(
      false
    );
    expect(
      contractSchema.safeParse({
        customer_id: "c1",
        bike_model: "VoltX",
        start_date: "2026-04-01",
        duration_months: 12,
        transaction_price: -100,
        bike_ssp: 0,
        subscription_ssp: 0,
      }).success
    ).toBe(false);
  });

  it("verifies deterministic demo dataset counts and reconciles all 7 accounting checks", () => {
    const demo = generateDeterministicDemoDataset();
    expect(demo.customers).toHaveLength(30);
    expect(demo.contracts).toHaveLength(30);
    expect(demo.contracts.filter((c) => c.status === "active")).toHaveLength(24);
    expect(demo.contracts.filter((c) => c.status === "cancelled")).toHaveLength(3);
    expect(demo.contracts.filter((c) => c.status === "completed")).toHaveLength(3);
    expect(demo.expenses.length).toBeGreaterThanOrEqual(40);
    expect(demo.cash_transactions.length).toBeGreaterThanOrEqual(60);

    const fyMonths = getFinancialYearMonths(demo.business_settings.financial_year);
    const checks = runAccountingVerification(demo, fyMonths);
    expect(checks).toHaveLength(7);
    for (const chk of checks) {
      expect(chk.status).toBe("verified");
    }

    const sql = generateSeedSql();
    fs.writeFileSync(path.join(process.cwd(), "supabase", "seed.sql"), sql, "utf-8");
    expect(sql).toContain("INSERT INTO public.customers");
    expect(sql).toContain("INSERT INTO public.contracts");
  });
});
