# RideShareEV — Subscription Revenue, Cost & Cash Management Platform

> **Powering Smarter Mobility Through Financial Intelligence.**  
> Academic Subject: Finance and Cost Accounting (Project A12 — Syllabus M1 + M2 + M4 + M5)

RideShareEV is a full-stack financial management SaaS application built for an electric bike subscription company. It manages the complete accounting lifecycle:

**Customer Contracts → Ind AS 115 SSP Allocation → Revenue Recognition & Contract Liabilities → Contribution & Break-Even Analysis → Cash Budget → Projected P&L & Reconciled Balance Sheet → Scenario Simulation → Accounting Verification → PDF & Excel Reports.**

---

## Tech Stack

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Radix UI primitives, Lucide React, Recharts, React Hook Form, Zod
- **Financial Precision:** `decimal.js` (`ROUND_HALF_UP`) + PostgreSQL `NUMERIC(14, 2)`
- **Backend:** Next.js Server Actions & Server Components
- **Database:** Supabase PostgreSQL (`@supabase/supabase-js`) with Row Level Security (RLS), SQL migrations, and deterministic demo seed
- **Exports:** `jspdf` + `jspdf-autotable` (PDF) and `xlsx` (Excel)

---

## Application Modules

1. **Executive Financial Dashboard (`/dashboard`)** — 10 live KPIs + 6 interactive Recharts charts with Financial Year & Monthly filters.
2. **Customers & Contracts (`/customers`, `/contracts`, `/contracts/[id]`)** — Full customer directory, bundled contract creation with live SSP preview, payment recording, bike delivery activation, 5-tab contract detail view, and early cancellation settlement.
3. **Ind AS 115 Revenue Recognition (`/revenue`)** — 5-step revenue engine separating Point-in-Time E-bike hardware delivery from Over-Time monthly subscription service, Contract Liability roll-forward, and an interactive **"Understand Ind AS 115"** guide.
4. **Contribution & Break-Even Analysis (`/contribution`, `/break-even`)** — Marginal costing calculator (`C = S − V`, `P/V Ratio`, `BEP`, `Margin of Safety`, `Target Profit`) with CVP chart and clear separation from one-time E-bike hardware margins.
5. **Cash Budget (`/cash-budget`)** — 12-month & single-month cash budgets (`Closing = Opening + Receipts − Payments`), minimum reserve alerts, and full transaction CRUD.
6. **Projected Financial Statements (`/statements`)** — Monthly & Annual P&L and double-entry reconciled Balance Sheet (`Assets = Equity + Liabilities`), period comparison, formula proof, and PDF/Excel export.
7. **Scenario Simulator (`/scenarios`)** — Non-destructive Optimistic, Base, Pessimistic, and custom simulations (growth, price shifts, Month-7 cancellation, payment delays, capex).
8. **Accounting Verification (`/verification`)** — 7 automated mathematical and accounting reconciliation checks with formula, inputs, expected vs actual, and verification status.
9. **Reports & Exports (`/reports`)** — 11 downloadable PDF and Excel reports with RideShareEV branding.
10. **Settings (`/settings`)** — Opening Balance Sheet balances, depreciation/tax/interest rates, Professor Read-Only vs Admin Editor mode, and safe Load/Reset Demo Data controls.

---

## Local Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Fill in your Supabase credentials:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
ADMIN_ACCESS_CODE=rideshare2026
```

> **Note:** If Supabase environment variables are not configured yet, RideShareEV automatically runs in **Local Persistent Store** mode (`.data/rideshareev-db.json`), seeded with the full 30-customer / 30-contract simulated dataset so you can test and persist changes immediately.

### 3. Supabase Database Setup & Seeding
1. Open the SQL Editor in your Supabase Dashboard.
2. Run [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql) to create all tables, constraints, indexes, and RLS read-only policies.
3. Run [`supabase/seed.sql`](./supabase/seed.sql) (or click **Load Demo Data** in `/settings` once connected with `SUPABASE_SERVICE_ROLE_KEY`) to insert the deterministic demo dataset:
   - 30 simulated Indian customers
   - 30 bundled contracts (24 active, 3 cancelled including a Month-7 cancellation, 3 completed)
   - 12-month Ind AS 115 revenue schedules
   - 51 fixed & variable expense entries
   - 100+ cash receipts, operational payments, capex & loan repayments

### 4. Run Development Server & Tests
```bash
# Run financial calculation unit tests
npm test

# Start Next.js dev server
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## Deployment to Vercel

1. Push the repository to GitHub (ensure `.env.local` and `.data/` are ignored by `.gitignore`).
2. Import the repository in **Vercel**.
3. Add the 4 environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_ACCESS_CODE`) in Vercel Project Settings → Environment Variables.
4. Deploy. All App Router pages use `force-dynamic` so refreshed pages always read live persisted Supabase data.
5. For classroom / professor demonstrations, toggle **Professor (Read-Only)** in the top navigation bar to lock edits while preserving full inspection and export capabilities.
