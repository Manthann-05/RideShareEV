# RideShareEV

## Subscription Revenue, Cost and Cash Management Platform

**Finance and Cost Accounting — Application-Based IA2**  
**Project A12 · K. J. Somaiya School of Engineering, Somaiya Vidyavihar University**

RideShareEV is a full-stack financial decision-support application for an electric-bike subscription business. It demonstrates how a commercial bundle can be translated into accounting entries, cost decisions and financial projections.

The application connects:

**Customers → Contracts → Ind AS 115 allocation → Revenue recognition → Contribution and break-even → Cash budget → Projected P&L and Balance Sheet → Scenarios → Verification → Reports**

---

## 1. Project Overview

The business sells an electric bike together with a subscription contract. The contract combines a bike with a service obligation, so the application does not treat the full transaction price as revenue on the date of delivery.

RideShareEV shows the complete accounting and management-accounting flow:

1. Capture customer and contract information.
2. Split the transaction price using relative standalone selling prices.
3. Recognise bike revenue at a point in time and subscription revenue over time.
4. Calculate contribution, P/V ratio and break-even subscribers.
5. Prepare a monthly cash budget and identify cash shortages.
6. Generate projected financial statements.
7. Test the effect of growth, pricing, cancellations and payment delays.
8. Reconcile and verify the key accounting identities.

This integrated approach covers the following syllabus areas:

| Syllabus area | Application |
|---|---|
| M1 — Accounting | Journal, ledger logic, customer balances, accrual and double-entry concepts |
| M2 — Financial Accounts | Projected P&L and Balance Sheet, contract liabilities and reconciliations |
| M4 — Costing Methods | Ind AS 115 contract accounting, marginal costing and contribution |
| M5 — Budgetary Control | Monthly cash budget, scenarios and cash alerts |

**Course outcomes:** CO1, CO2 and CO4.

---

## 2. Main Features

### 2.1 Executive Dashboard

The dashboard provides an overview of the business, including:

- Active and cancelled contracts
- Recognised bike and subscription revenue
- Contract liability and receivables
- Monthly and annual contribution
- Break-even subscribers
- Closing cash and cash shortages
- Financial-year and monthly filters
- Revenue, cash and financial trend charts

Route: `/dashboard`

### 2.2 Customers and Contracts

The customer and contract module maintains:

- Customer profile and status
- Bike model and contract term
- Transaction price
- Standalone selling prices for the bike and subscription
- Payment received
- Delivery date
- Refund policy
- Cancellation date and reason

Contracts can be created, viewed and cancelled. The interface calculates the price allocation preview before saving a contract.

Routes:

- `/customers`
- `/contracts`
- `/contracts/[id]`

### 2.3 Ind AS 115 Revenue Recognition

The revenue module applies five performance-obligation concepts:

1. Identify the contract.
2. Identify separate performance obligations.
3. Determine the transaction price.
4. Allocate the transaction price relative to standalone selling prices.
5. Recognise revenue when or as each performance obligation is satisfied.

For this application:

- **E-bike:** recognised as a point-in-time sale at delivery
- **Subscription:** recognised straight-line over the contract term
- **Contract liability:** represents cash received but not yet recognised as revenue
- **Trade receivable / contract asset:** arises when recognised revenue exceeds cash collected

The system also computes a monthly revenue schedule and adjusts future recognition in the event of cancellation.

Example allocation:

```text
Transaction price:             ₹36,000
Bike standalone selling price: ₹30,000
Subscription SSP:              ₹12,000
Total SSP:                     ₹42,000

Allocated bike revenue:
₹36,000 × (₹30,000 ÷ ₹42,000) = ₹25,714.29

Allocated subscription revenue:
₹36,000 × (₹12,000 ÷ ₹42,000) = ₹10,285.71
```

The allocated amounts reconcile exactly to the transaction price.

Route: `/revenue`

### 2.4 Month-7 Cancellation

The cancellation settlement function calculates:

- Months recognised before cancellation
- Bike revenue already recognised
- Subscription revenue already recognised
- Unrecognised consideration
- Unearned cash balance
- Refund under the selected policy
- Revenue retained through forfeiture

Supported refund policies are:

- Pro-rata refund
- Partial refund with a 50% cancellation fee
- No refund
- Custom refund amount

After cancellation, the application stops future subscription recognition and updates the contract liability and cash forecast.

Route: `/contracts/[id]`

### 2.5 Contribution and Break-Even Analysis

RideShareEV separates recurring subscription economics from the one-time e-bike sale.

```text
Contribution per subscriber = Selling price per month − Variable cost per subscriber
P/V ratio                  = Contribution per subscriber ÷ Selling price
Break-even subscribers     = Fixed monthly costs ÷ Contribution per subscriber
Target-profit subscribers  = (Fixed monthly costs + Target profit) ÷ Contribution
Margin of safety           = Active subscribers − Break-even subscribers
```

The application:

- Uses recurring subscription selling price and variable cost
- Separates bike procurement from recurring costs
- Handles non-positive contribution safely
- Generates a cost-volume-profit chart
- Calculates target-profit subscriber volume
- Shows whether the business is operating above or below break-even

Routes:

- `/contribution`
- `/break-even`

### 2.6 Cash Budget

The cash budget applies:

```text
Closing cash = Opening cash + Total receipts − Total payments
```

It provides monthly and annual views of:

- Customer advances
- Subscription collections
- Other receipts
- Operating expenses
- Salaries
- Maintenance
- Marketing
- Equipment purchases
- Refunds
- Loan repayments
- Other payments

The dashboard and cash-budget page flag months below the configured minimum reserve. The default reserve is ₹1,50,000.

Route: `/cash-budget`

### 2.7 Projected Financial Statements

The statements module produces monthly and annual projections:

**Projected P&L**

- E-bike revenue
- Subscription revenue
- Settlement adjustments
- Variable costs
- Contribution
- Fixed operating expenses
- Depreciation
- Finance costs
- Profit before tax
- Tax expense
- Net profit

**Projected Balance Sheet**

- Property, plant and equipment
- Cash
- Trade receivables
- Contract assets and liabilities
- Share capital
- Retained earnings
- Loans and other liabilities

The Balance Sheet is reconciled against:

```text
Total Assets = Total Equity + Total Liabilities
```

Route: `/statements`

### 2.8 Scenario Simulator

The scenario module supports non-destructive what-if analysis:

- Optimistic
- Base
- Pessimistic
- Custom

Available assumptions include subscriber growth, subscription pricing, bike pricing, payment delays, contract cancellation and additional capital expenditure.

Scenarios can be used to compare break-even subscribers, contribution, cash and projected profitability without changing the stored demo data.

Route: `/scenarios`

### 2.9 Accounting Verification

The verification page is a built-in accounting audit summary. It checks:

1. Relative SSP allocation equals transaction price.
2. Full-term subscription schedules reconcile to allocated subscription consideration.
3. Contract liabilities reconcile to customer cash and recognised revenue.
4. Contribution equals selling price minus variable cost.
5. Break-even and margin of safety calculations reconcile.
6. Monthly and annual cash movements reconcile.
7. Projected Balance Sheet Assets equal Equity plus Liabilities.

Each check shows formula, inputs, expected result, actual result and status:

- **Verified**
- **Needs attention**
- **Not applicable**

Route: `/verification`

### 2.10 Reports and Exports

The Reports Centre provides PDF and Excel downloads for:

- Customer register
- Contract register
- Ind AS 115 transaction-price allocation
- Monthly revenue schedule
- Deferred revenue and contract liability
- Contribution statement
- Break-even report
- Monthly cash budget
- Projected P&L
- Projected Balance Sheet
- Scenario comparison

Routes:

- `/reports`
- `/settings`

### 2.11 Professor Read-Only Mode

RideShareEV supports a read-only presentation mode for a live demonstration.

- **Admin / Editor:** permits data changes
- **Professor / Read-Only:** disables write operations

The mode can be switched from the top navigation bar. Reports and verification remain available in read-only mode.

---

## 3. Demonstration Flow

The recommended live presentation sequence is:

1. Open `/dashboard` and explain the current contract, revenue and cash position.
2. Open `/contracts`, create or select a contract and show the live SSP allocation.
3. Open `/revenue` and demonstrate the point-in-time bike revenue and over-time subscription revenue.
4. Open a Month-7 cancelled contract and show the refund, deferred revenue and future recognition adjustment.
5. Open `/contribution` and `/break-even` to explain the contribution formula and subscriber break-even.
6. Open `/cash-budget` to show the closing-cash calculation and shortage alerts.
7. Open `/statements` to demonstrate projected P&L and the reconciled Balance Sheet.
8. Open `/scenarios` and compare base and pessimistic assumptions.
9. Open `/verification` and explain which controls are verified.
10. Export a PDF or Excel report from `/reports`.

### Suggested Viva Questions and Answers

**Why is the bike and subscription not recognised as one undivided sale?**  
The contract contains distinct performance obligations satisfied at different times. The bike is transferred at delivery, while subscription service is performed over the contract term.

**How is transaction price allocated?**  
The transaction price is allocated in proportion to the standalone selling prices of the bike and subscription.

**Why is contract liability created?**  
Cash may be collected before the related subscription service is recognised. Until recognition, the unperformed obligation is presented as a contract liability.

**What is contribution per subscriber?**  
It is the selling price per subscriber minus recurring variable cost per subscriber.

**Why does a cancellation affect cash and revenue?**  
It stops future recognition, reverses or adjusts the unearned contract balance, may trigger a refund and may create cancellation or forfeited-revenue settlement entries.

**How does the cash budget differ from P&L?**  
P&L recognises revenue and expenses when earned or incurred. Cash budget measures actual and projected cash receipts and payments, so profit and cash closing can differ.

---

## 4. Calculation and Data Flow

```text
Contract input
  ├── Standalone selling price allocation
  ├── Revenue schedule
  │     ├── Bike revenue
  │     ├── Subscription revenue
  │     └── Contract liability / receivable
  ├── Contribution input
  │     ├── Contribution per subscriber
  │     └── Break-even and margin of safety
  ├── Cash transactions
  │     └── Monthly cash budget
  └── Revenue + expenses + transactions
        ├── Projected P&L
        ├── Projected Balance Sheet
        └── Verification checks
```

### Precision Rules

- Financial calculations use `decimal.js`.
- Monetary results use `ROUND_HALF_UP`.
- Database values use PostgreSQL `NUMERIC(14, 2)` where Supabase is enabled.
- Allocation remainder is assigned to the subscription portion so that total allocation exactly equals transaction price.

---

## 5. Technology Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 with App Router |
| Language | TypeScript |
| UI | React 19, Tailwind CSS, Radix UI, Lucide React |
| Charts | Recharts |
| Forms | React Hook Form and Zod |
| Calculations | Decimal.js |
| Database | Supabase PostgreSQL |
| Local fallback | JSON file persistent store |
| Exports | jsPDF, jsPDF-AutoTable and XLSX |

Server Components and Server Actions are used for application data access. `force-dynamic` is enabled on App Router pages so refreshed views read the latest persisted data.

---

## 6. Repository Structure

```text
src/
├── app/                     # App Router pages and layouts
├── components/
│   ├── layout/              # Sidebar, navigation and access mode
│   ├── dashboard/           # Executive dashboard
│   ├── contracts/           # Contract list and detail views
│   ├── revenue/             # Ind AS 115 schedule
│   ├── contribution/        # Contribution and BEP
│   ├── cash-budget/         # Cash planning
│   ├── statements/          # P&L and Balance Sheet
│   ├── scenarios/           # What-if scenarios
│   ├── verification/        # Reconciliation checks
│   └── reports/             # PDF and Excel exports
├── actions/                 # Mutations through Server Actions
├── lib/
│   ├── calculations/        # Accounting and finance engines
│   ├── db/                  # Supabase and local repository
│   ├── seed/                # Deterministic demo dataset
│   └── utils/               # Formatting and exports
└── types/
    └── accounting.ts         # Shared data contracts
```

---

## 7. Local Installation

### Prerequisites

- Node.js 20 or later
- npm
- Optional: Supabase project

### Install and Run

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

The application defaults to local persistent storage if Supabase credentials are not configured. Demo data is stored in `.data/rideshareev-db.json`.

### Run Tests

```powershell
npm test
```

The test suite covers:

- Ind AS 115 allocation and revenue schedules
- Month-7 cancellation
- Partial payments and contract assets
- Contribution and break-even calculations
- Cash-budget balances
- Projected financial statement reconciliation
- Validation and demo-dataset calculations

### Run a Production Build

```powershell
npm run build
npm start
```

---

## 8. Supabase Configuration

Copy `.env.example` to `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
ADMIN_ACCESS_CODE=rideshare2026
```

### Database Setup

1. Open the Supabase SQL Editor.
2. Run `supabase/migrations/001_initial_schema.sql`.
3. Load `supabase/seed.sql`, or use **Load Demo Data** in `/settings`.

The seed dataset includes:

- 30 customers
- 30 contracts
- 24 active contracts
- 3 cancelled contracts
- 3 completed contracts
- 12-month revenue schedules
- Fixed and variable expenses
- Cash receipts and payments
- Equipment purchases and loan repayments

### Storage Modes

| Mode | Storage | Typical use |
|---|---|---|
| Local Persistent Store | `.data/rideshareev-db.json` | Immediate classroom demo without external setup |
| Supabase | PostgreSQL | Persistent shared database and deployment |

---

## 9. Data Editing and Reset

In `/settings`, the application provides:

- Financial year
- Opening cash
- Opening PPE
- Opening assets and share capital
- Loan balance
- Depreciation, tax and interest assumptions
- Minimum cash alert threshold
- Access mode
- Load demo data
- Reset demo data

Before a class presentation, load or reset the deterministic demo dataset so all examples start from the same known position.

---

## 10. Deployment

For deployment on Vercel:

1. Push the repository to GitHub.
2. Import it into Vercel.
3. Configure the four environment variables from `.env.example`.
4. Run the Supabase migration and seed if database mode is used.
5. Deploy the application.

Do not commit `.env.local`, service-role credentials or `.data/`.

---

## 11. Accounting Scope and Assumptions

RideShareEV is an academic management and accounting model. It demonstrates the application of concepts covered in Finance and Cost Accounting; it is not a statutory audit or a complete implementation of every Ind AS 115 exception.

Key assumptions include:

- The bike is delivered at contract start.
- Subscription revenue is recognised evenly over the contract term.
- SSP values are inputs supplied for allocation.
- Fixed and variable expenses are classified at source.
- Cancellation changes are modelled through refund and settlement policies.
- Tax, depreciation and interest use configurable rates.
- The demo uses the financial year 2026–27.

---

## 12. Summary

RideShareEV demonstrates an end-to-end financial information flow:

- Contract terms determine standalone selling-price allocation.
- Allocation determines revenue recognition and contract liabilities.
- Recognised revenue and cost behaviour determine contribution and break-even.
- Cash receipts and payments determine liquidity.
- Revenue, cost and cash movements feed projected P&L and Balance Sheet.
- Scenarios test management decisions.
- Verification checks ensure results reconcile.

This makes the application suitable for a live demonstration, viva voce and classroom explanation of the relationship between accounting, costing, budgeting and financial decision-making.
