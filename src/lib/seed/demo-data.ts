import type {
  BusinessSettings,
  CashTransaction,
  Contract,
  Customer,
  DatabaseSnapshot,
  Expense,
  FinancialRecord,
} from "@/types/accounting";
import {
  addMonthsToPeriod,
  buildRevenueRecordsForContracts,
  calculateCancellationSettlement,
} from "@/lib/calculations/revenue";
import { getFinancialYearMonths } from "@/lib/utils/format";
import { generateFinancialStatements } from "@/lib/calculations/financial-statements";
import { buildCashBudget } from "@/lib/calculations/cash-budget";
import { deriveRecurringDefaults } from "@/lib/calculations/contribution";
import { calculateBreakEven } from "@/lib/calculations/break-even";

// Deterministic UUID v4-like generator for reproducible demo records
function demoUuid(prefix: string, idx: number): string {
  const hex = idx.toString(16).padStart(12, "0");
  const p = prefix.padStart(8, "0").slice(0, 8);
  return `${p}-0000-4000-8000-${hex}`;
}

const CUSTOMER_NAMES = [
  "Aarav Sharma",
  "Priya Nair",
  "Rohan Deshmukh",
  "Ananya Iyer",
  "Vikramaditya Joshi",
  "Sneha Kulkarni",
  "Aditya Mehta",
  "Kavya Reddy",
  "Siddharth Verma",
  "Meera Patel",
  "Arjun Malhotra",
  "Diya Chatterjee",
  "Karanveer Singh",
  "Ishita Banerjee",
  "Nikhil Agarwal",
  "Pooja Gokhale",
  "Rahul Menon",
  "Tanvi Bhat",
  "Varun Kapoor",
  "Nandini Rao",
  "Devansh Tiwari",
  "Shruti Hegde",
  "Pranav Sawant",
  "Riya Deshpande",
  "Harshvardhan Gupta",
  "Aditi Saxena",
  "Yashwant Patil",
  "Neha Chawla",
  "Saurabh Mishra",
  "Kritika Krishnan",
];

const BIKE_MODELS = [
  { name: "VoltX Pro", tp: 36000, bikeSsp: 30000, subSsp: 12000, duration: 12 },
  { name: "EcoCity S1", tp: 30000, bikeSsp: 24000, subSsp: 10000, duration: 12 },
  { name: "UrbanGlide E2", tp: 42000, bikeSsp: 32000, subSsp: 16000, duration: 18 },
  { name: "CargoMax EV", tp: 48000, bikeSsp: 38000, subSsp: 18000, duration: 24 },
];

function endDateFromStart(startDate: string, durationMonths: number): string {
  const endMonth = addMonthsToPeriod(startDate, durationMonths - 1);
  const [y, m] = endMonth.split("-").map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${endMonth}-${String(lastDay).padStart(2, "0")}`;
}

export function generateDeterministicDemoDataset(): DatabaseSnapshot {
  const settings: BusinessSettings = {
    id: demoUuid("00000001", 1),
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
    min_cash_alert_threshold: 150000,
    default_bike_variable_cost: 18000,
    default_sub_variable_cost_per_month: 420,
    demo_mode: true,
    updated_at: "2026-04-01T09:00:00.000Z",
  };

  // 1. 30 Sample Customers
  const customers: Customer[] = CUSTOMER_NAMES.map((name, i) => {
    const num = i + 1;
    const slug = name.toLowerCase().replace(/[^a-z]+/g, ".");
    const status = num >= 25 && num <= 27 ? "churned" : "active";
    const startMonth = num <= 18 ? "2026-04" : num <= 24 ? "2026-06" : "2026-04";
    return {
      id: demoUuid("10000000", num),
      customer_code: `CUST-${String(num).padStart(3, "0")}`,
      full_name: name,
      email: `${slug}@example.in`,
      phone: `+91 98201 ${String(10000 + num * 137).slice(0, 5)}`,
      status,
      is_demo: true,
      created_at: `${startMonth}-01T09:00:00.000Z`,
    };
  });

  // 2. 30 Sample Contracts (24 active, 3 cancelled, 3 completed)
  const contracts: Contract[] = [];
  const cashTransactions: CashTransaction[] = [];
  let cashIdx = 1;

  for (let i = 0; i < 30; i++) {
    const num = i + 1;
    const customer = customers[i];
    const id = demoUuid("20000000", num);
    const code = `CON-${String(num).padStart(3, "0")}`;

    // 1..24: Active
    // 25..27: Cancelled (including Month-7 cancellation)
    // 28..30: Completed (6-month contracts Apr-Sep 2026)
    let status: Contract["status"] = "active";
    let model = BIKE_MODELS[i % BIKE_MODELS.length];
    let startDate = "2026-04-01";
    let duration = model.duration;
    let cancelledAt: string | null = null;
    let cancellationReason: string | null = null;
    let refundPolicy: Contract["refund_policy"] = "pro_rata_refund";
    let refundAmount = 0;

    if (num >= 13 && num <= 18) {
      startDate = "2026-05-01";
    } else if (num >= 19 && num <= 24) {
      startDate = "2026-06-01";
    } else if (num >= 25 && num <= 27) {
      status = "cancelled";
      model = BIKE_MODELS[0]; // VoltX Pro ₹36,000 / 12m
      startDate = "2026-04-01";
      duration = 12;
      if (num === 25) {
        // Month-7 cancellation (Oct 2026) with pro-rata refund
        cancelledAt = "2026-10-15";
        cancellationReason = "Month-7 relocation to another city (Simulated)";
        refundPolicy = "pro_rata_refund";
      } else if (num === 26) {
        cancelledAt = "2026-09-18";
        cancellationReason = "Switched to personal four-wheeler (Simulated)";
        refundPolicy = "partial_refund_fee";
      } else {
        cancelledAt = "2026-08-20";
        cancellationReason = "Early exit under non-refundable corporate plan (Simulated)";
        refundPolicy = "no_refund";
      }
    } else if (num >= 28) {
      status = "completed";
      model = { name: "EcoCity S1 (6M)", tp: 24000, bikeSsp: 20000, subSsp: 7000, duration: 6 };
      startDate = "2026-04-01";
      duration = 6;
    }

    const endDate = endDateFromStart(startDate, duration);
    const deliveryDate = `${startDate.slice(0, 7)}-04`;

    // Mix of full upfront payments (22 contracts) and partial/two-tranche payments (8 contracts)
    const isPartial = num % 4 === 0 && status === "active";
    const initialCollection = isPartial
      ? Math.round(model.tp * 0.6)
      : model.tp;
    const secondTrancheMonth = addMonthsToPeriod(startDate, 3);
    const secondCollection = isPartial ? model.tp - initialCollection : 0;
    const totalCollected = initialCollection + secondCollection;

    if (status === "cancelled" && cancelledAt) {
      const settlement = calculateCancellationSettlement(
        {
          start_date: startDate,
          duration_months: duration,
          transaction_price: model.tp,
          bike_ssp: model.bikeSsp,
          subscription_ssp: model.subSsp,
          amount_received: totalCollected,
          delivery_date: deliveryDate,
          refund_policy: refundPolicy,
          refund_amount: 0,
        },
        cancelledAt,
        refundPolicy
      );
      refundAmount = settlement.refundAmount;
    }

    contracts.push({
      id,
      contract_code: code,
      customer_id: customer.id,
      bike_model: model.name,
      start_date: startDate,
      end_date: endDate,
      duration_months: duration,
      transaction_price: model.tp,
      bike_ssp: model.bikeSsp,
      subscription_ssp: model.subSsp,
      amount_received: totalCollected,
      delivery_date: deliveryDate,
      status,
      refund_policy: refundPolicy,
      cancelled_at: cancelledAt,
      cancellation_reason: cancellationReason,
      refund_amount: refundAmount,
      is_demo: true,
      created_at: `${startDate}T10:00:00.000Z`,
      updated_at: `${cancelledAt ?? startDate}T10:00:00.000Z`,
    });

    // Cash receipts for contract
    cashTransactions.push({
      id: demoUuid("30000000", cashIdx++),
      description: `${isPartial ? "Advance tranche (60%)" : "Full upfront collection"} — ${code} (${customer.full_name}) [Simulated]`,
      transaction_type: "receipt",
      category: "customer_advance",
      amount: initialCollection,
      transaction_date: `${startDate.slice(0, 7)}-02`,
      customer_id: customer.id,
      contract_id: id,
      is_demo: true,
      created_at: `${startDate.slice(0, 7)}-02T10:00:00.000Z`,
    });

    if (secondCollection > 0) {
      cashTransactions.push({
        id: demoUuid("30000000", cashIdx++),
        description: `Balance instalment (40%) — ${code} (${customer.full_name}) [Simulated]`,
        transaction_type: "receipt",
        category: "subscription_collection",
        amount: secondCollection,
        transaction_date: `${secondTrancheMonth}-10`,
        customer_id: customer.id,
        contract_id: id,
        is_demo: true,
        created_at: `${secondTrancheMonth}-10T10:00:00.000Z`,
      });
    }

    if (refundAmount > 0 && cancelledAt) {
      cashTransactions.push({
        id: demoUuid("30000000", cashIdx++),
        description: `Cancellation refund settlement — ${code} (${customer.full_name}) [Simulated]`,
        transaction_type: "payment",
        category: "refund",
        amount: refundAmount,
        transaction_date: cancelledAt,
        customer_id: customer.id,
        contract_id: id,
        is_demo: true,
        created_at: `${cancelledAt}T15:00:00.000Z`,
      });
    }
  }

  // 3. 48+ Expenses across FY 2026-27 (Fixed + Variable)
  const fyMonths = getFinancialYearMonths("FY 2026-27");
  const expenses: Expense[] = [];
  let expIdx = 1;

  for (let mIdx = 0; mIdx < fyMonths.length; mIdx++) {
    const m = fyMonths[mIdx];
    // Fixed monthly expenses (~₹48,000/month total so 24-30 active subs is realistic)
    expenses.push(
      {
        id: demoUuid("40000000", expIdx++),
        description: `Fleet Ops & Hub Staff Salaries — ${m} [Simulated]`,
        category: "salaries",
        cost_type: "fixed",
        amount: 28000,
        expense_date: `${m}-28`,
        is_demo: true,
        created_at: `${m}-28T10:00:00.000Z`,
      },
      {
        id: demoUuid("40000000", expIdx++),
        description: `Charging Hub & Workshop Rent — ${m} [Simulated]`,
        category: "rent_facility",
        cost_type: "fixed",
        amount: 12000,
        expense_date: `${m}-05`,
        is_demo: true,
        created_at: `${m}-05T10:00:00.000Z`,
      },
      {
        id: demoUuid("40000000", expIdx++),
        description: `Digital Marketing & Rider Acquisition — ${m} [Simulated]`,
        category: "marketing",
        cost_type: "fixed",
        amount: 6000,
        expense_date: `${m}-15`,
        is_demo: true,
        created_at: `${m}-15T10:00:00.000Z`,
      },
      {
        id: demoUuid("40000000", expIdx++),
        description: `Battery Swapping & Preventive Maintenance — ${m} [Simulated]`,
        category: "battery_maintenance",
        cost_type: "variable",
        amount: 10500 + (mIdx % 3) * 750,
        expense_date: `${m}-20`,
        is_demo: true,
        created_at: `${m}-20T10:00:00.000Z`,
      }
    );

    // Cash payments matching monthly operations
    cashTransactions.push(
      {
        id: demoUuid("30000000", cashIdx++),
        description: `Monthly Payroll Disbursement — ${m} [Simulated]`,
        transaction_type: "payment",
        category: "salaries",
        amount: 28000,
        transaction_date: `${m}-28`,
        customer_id: null,
        contract_id: null,
        is_demo: true,
        created_at: `${m}-28T11:00:00.000Z`,
      },
      {
        id: demoUuid("30000000", cashIdx++),
        description: `Hub Rent & Utilities Payment — ${m} [Simulated]`,
        transaction_type: "payment",
        category: "operating_expense",
        amount: 12000,
        transaction_date: `${m}-05`,
        customer_id: null,
        contract_id: null,
        is_demo: true,
        created_at: `${m}-05T11:00:00.000Z`,
      },
      {
        id: demoUuid("30000000", cashIdx++),
        description: `Battery & Fleet Maintenance Paid — ${m} [Simulated]`,
        transaction_type: "payment",
        category: "maintenance",
        amount: 10500 + (mIdx % 3) * 750,
        transaction_date: `${m}-20`,
        customer_id: null,
        contract_id: null,
        is_demo: true,
        created_at: `${m}-20T11:00:00.000Z`,
      }
    );

    // Quarterly marketing, capex & loan repayments
    if (mIdx % 2 === 0) {
      cashTransactions.push({
        id: demoUuid("30000000", cashIdx++),
        description: `Marketing Campaign Payment — ${m} [Simulated]`,
        transaction_type: "payment",
        category: "marketing",
        amount: 12000,
        transaction_date: `${m}-16`,
        customer_id: null,
        contract_id: null,
        is_demo: true,
        created_at: `${m}-16T11:00:00.000Z`,
      });
    }
  }

  // Variable Bike Procurement COGS entries for delivered bikes in Apr, May, Jun 2026
  const bikeBatches = [
    { month: "2026-04", count: 18, amount: 324000 },
    { month: "2026-05", count: 6, amount: 114000 },
    { month: "2026-06", count: 6, amount: 120000 },
  ];
  for (const batch of bikeBatches) {
    expenses.push({
      id: demoUuid("40000000", expIdx++),
      description: `E-Bike Hardware Procurement (${batch.count} units) — ${batch.month} [Simulated]`,
      category: "bike_procurement",
      cost_type: "variable",
      amount: batch.amount,
      expense_date: `${batch.month}-03`,
      is_demo: true,
      created_at: `${batch.month}-03T09:00:00.000Z`,
    });
    cashTransactions.push({
      id: demoUuid("30000000", cashIdx++),
      description: `OEM E-Bike Batch Payment (${batch.count} units) — ${batch.month} [Simulated]`,
      transaction_type: "payment",
      category: "operating_expense",
      amount: batch.amount,
      transaction_date: `${batch.month}-03`,
      customer_id: null,
      contract_id: null,
      is_demo: true,
      created_at: `${batch.month}-03T12:00:00.000Z`,
    });
  }

  // Additional Equipment Capex + Loan Repayment + Fleet B2B Grant Receipt
  cashTransactions.push(
    {
      id: demoUuid("30000000", cashIdx++),
      description: "Fast-Charging Dock Expansion (Capex) [Simulated]",
      transaction_type: "payment",
      category: "equipment_purchase",
      amount: 125000,
      transaction_date: "2026-07-12",
      customer_id: null,
      contract_id: null,
      is_demo: true,
      created_at: "2026-07-12T10:00:00.000Z",
    },
    {
      id: demoUuid("30000000", cashIdx++),
      description: "EV Term Loan Principal Instalment Q2 [Simulated]",
      transaction_type: "payment",
      category: "loan_repayment",
      amount: 50000,
      transaction_date: "2026-09-25",
      customer_id: null,
      contract_id: null,
      is_demo: true,
      created_at: "2026-09-25T10:00:00.000Z",
    },
    {
      id: demoUuid("30000000", cashIdx++),
      description: "EV Term Loan Principal Instalment Q4 [Simulated]",
      transaction_type: "payment",
      category: "loan_repayment",
      amount: 50000,
      transaction_date: "2027-02-25",
      customer_id: null,
      contract_id: null,
      is_demo: true,
      created_at: "2027-02-25T10:00:00.000Z",
    }
  );

  // Build Ind AS 115 Revenue Records across 12 months
  const revenueRecords = buildRevenueRecordsForContracts(contracts, cashTransactions);

  // Build Financial Record summary for FY 2026-27
  const statements = generateFinancialStatements({
    contracts,
    revenueRecords,
    expenses,
    cashTransactions,
    settings,
    periodMonths: fyMonths,
  });
  const cashBudget = buildCashBudget(
    settings.opening_cash,
    cashTransactions,
    fyMonths,
    settings.min_cash_alert_threshold
  );
  const contribInput = deriveRecurringDefaults(contracts, revenueRecords, expenses, fyMonths);
  const bep = calculateBreakEven(contribInput);

  const financialRecords: FinancialRecord[] = [
    {
      id: demoUuid("50000000", 1),
      financial_period: "FY 2026-27",
      opening_cash: cashBudget.openingCash,
      closing_cash: cashBudget.closingCash,
      total_revenue: statements.annualPnL.totalRevenue,
      total_expenses:
        statements.annualPnL.variableCosts +
        statements.annualPnL.fixedOperatingExpenses +
        statements.annualPnL.depreciation +
        statements.annualPnL.financeCosts +
        statements.annualPnL.taxExpense,
      contribution: statements.annualPnL.contribution,
      break_even_subscribers: bep.breakEvenSubscribers ?? 0,
      net_profit: statements.annualPnL.netProfit,
      created_at: "2026-04-01T09:00:00.000Z",
    },
  ];

  return {
    customers,
    contracts,
    revenue_records: revenueRecords,
    expenses,
    cash_transactions: cashTransactions,
    financial_records: financialRecords,
    business_settings: settings,
  };
}
