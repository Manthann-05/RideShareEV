# RideShareEV

## Subscription Revenue, Cost and Cash Management

RideShareEV is a financial planning and accounting application for an electric-bike subscription business. It connects bundled customer contracts to revenue recognition, contribution analysis, break-even planning, cash forecasting and projected financial statements.

**Live application:** [ride-share-ev.vercel.app](https://ride-share-ev.vercel.app)

```text
Customers and contracts
        |
        v
Ind AS 115 price allocation and revenue schedule
        |
        +--> Contribution and subscriber break-even
        |
        +--> Cash budget
        |
        v
Projected P&L and Balance Sheet
        |
        v
Scenarios and accounting verification
```

## Product scope

The business model combines an e-bike with a subscription service. Because the bike and the service are satisfied at different times, the application allocates the contract price between these performance obligations and recognises their revenue on the relevant schedule.

### Dashboard

The dashboard summarises customers, contract value, recognised revenue, deferred revenue, contribution, break-even subscribers, cash and projected profit. Charts show revenue and expenses, subscriber levels, deferred revenue, cash flow, break-even and the mix of bike and subscription revenue.

Route: `/dashboard` (the root route `/` redirects here)

### Customers and contracts

Maintain customer records and bundled e-bike subscription contracts. Contract details include the bike model, term, transaction price, standalone selling prices (SSPs), amount received, delivery date and cancellation policy. The contract views support payment recording, bike delivery and cancellation settlement.

Routes:

- `/customers`
- `/contracts`
- `/contracts/[id]`

### Ind AS 115 revenue recognition

The revenue schedule allocates the transaction price to the e-bike and subscription using their relative SSPs:

```text
Total SSP = E-bike SSP + Subscription SSP
E-bike allocation = Transaction price x E-bike SSP / Total SSP
Subscription allocation = Transaction price x Subscription SSP / Total SSP
```

- E-bike revenue is recognised at the point of delivery.
- Subscription revenue is recognised over the service term.
- Cash received before the related service is delivered is reflected as a contract liability.
- If recognised revenue is greater than cash collected, the difference is tracked as a contract asset / receivable.
- Contract cancellation stops future subscription recognition and calculates the settlement under the contract's refund policy.

The allocation remainder is assigned to the subscription portion so the total allocated amount reconciles to the transaction price.

Route: `/revenue`

### Contribution and break-even

Recurring subscription economics are analysed separately from one-time e-bike sales.

```text
Contribution per subscriber = Monthly subscription price - Variable cost per subscriber
P/V ratio = Contribution per subscriber / Monthly subscription price
Break-even subscribers = Fixed monthly expenses / Contribution per subscriber
Target-profit subscribers = (Fixed monthly expenses + Target profit) / Contribution per subscriber
Margin of safety = Active subscribers - Break-even subscribers
```

The analysis includes a cost-volume-profit chart and handles cases where contribution is zero or negative, for which break-even cannot be reached.

Routes:

- `/contribution`
- `/break-even`

### Cash budget

The cash budget projects monthly receipts, payments and closing cash:

```text
Closing cash = Opening cash + Receipts - Payments
```

Cash categories include customer advances, subscription collections, operating expenses, salaries, maintenance, marketing, equipment purchases, refunds, loan repayments and other transactions. A configurable minimum cash threshold flags low-cash months.

Route: `/cash-budget`

### Projected financial statements

The statements module prepares monthly and annual projections.

**Projected P&L** includes e-bike and subscription revenue, settlement adjustments, variable costs, contribution, fixed operating expenses, depreciation, finance costs, tax and net profit.

**Projected Balance Sheet** includes property, plant and equipment, cash, receivables, contract liabilities, equity, loans and other balances. The application checks that:

```text
Total assets = Total equity + Total liabilities
```

Route: `/statements`

### Scenario simulator

Compare optimistic, base, pessimistic and custom cases without changing the saved business data. Scenario inputs include subscriber growth, subscription price changes, maintenance and fixed-cost changes, collection delays, Month-7 cancellations and additional equipment purchases.

The comparison reports subscribers, revenue, deferred revenue, contribution per subscriber, break-even, cash, profit, assets, liabilities and equity.

Route: `/scenarios`

### Accounting verification

Automated checks compare expected and actual results for transaction-price allocation, subscription schedules, contract-liability movement, contribution, break-even, cash movement and Balance Sheet equality. Each check reports its formula, inputs, results and status.

Route: `/verification`

### Settings and exports

Settings control opening balances, depreciation, tax, interest and the minimum cash alert threshold.

PDF and Excel exports are available in the customer, contract, revenue, contribution, cash budget, scenario and financial statement views.

Route: `/settings`

## Financial assumptions

- The configured financial year is `FY 2026-27`.
- The e-bike performance obligation is satisfied at delivery.
- Subscription revenue is recognised evenly over the contract term.
- SSPs and expense classifications are supplied as business inputs.
- Refund and cancellation settlements follow the policy selected on the contract.
- Depreciation, tax, interest and minimum cash threshold are configurable.
- This is a decision-support model; it does not cover every accounting judgement or replace professional accounting advice.

## Technology

| Area | Technology |
|---|---|
| Web framework | Next.js App Router |
| Language | TypeScript |
| UI | React, Tailwind CSS, Radix UI, Lucide |
| Charts | Recharts |
| Forms and validation | React Hook Form, Zod |
| Financial calculations | Decimal.js |
| Persistent database | Supabase PostgreSQL |
| Local fallback | JSON file store |
| Document exports | jsPDF, jsPDF-AutoTable, ExcelJS |

Financial calculations use decimal arithmetic with `ROUND_HALF_UP`. Supabase numeric columns use PostgreSQL `NUMERIC(14, 2)`.

## Application routes

| Route | Purpose |
|---|---|
| `/dashboard` | Business metrics and financial charts |
| `/customers` | Customer directory and customer management |
| `/contracts` | Contract register and contract creation |
| `/contracts/[id]` | Contract detail, payment, delivery and cancellation |
| `/revenue` | Ind AS 115 allocation and revenue schedules |
| `/contribution` | Recurring contribution analysis |
| `/break-even` | Break-even and cost-volume-profit analysis |
| `/cash-budget` | Monthly and annual cash budget |
| `/statements` | Projected P&L and Balance Sheet |
| `/scenarios` | Non-destructive financial scenarios |
| `/verification` | Accounting reconciliation checks |
| `/settings` | Opening balances and calculation assumptions |

## Local development

### Prerequisites

- Node.js 20 or later
- npm

### Install and run

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Run the calculation test suite:

```powershell
npm test
```

Build and run the production version locally:

```powershell
npm run build
npm start
```

## Database configuration

Create `.env.local` from `.env.example` and set the Supabase project values:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Keep the service-role key server-side. Do not expose it through `NEXT_PUBLIC_` variables or commit `.env.local`.

### Initialize Supabase

Apply migrations in order:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_grant_permissions.sql`

The second migration grants database privileges to the server-side `service_role`; it does not grant anonymous table access. After applying the schema, the application populates deterministic demo data when the customer and contract tables are both empty. The SQL seed is also available at `supabase/seed.sql`.

### Storage modes

| Mode | Description |
|---|---|
| Supabase | Shared, persistent database for deployments and configured environments |
| Local persistent store | `.data/rideshareev-db.json`; used when Supabase configuration is absent |

Use Supabase for deployed data. A local JSON file is not a durable storage option for serverless deployments.

## Demo dataset

The deterministic seed contains 30 simulated customers and 30 contracts: 24 active, 3 cancelled and 3 completed. It includes revenue schedules, fixed and variable expenses, cash receipts and payments, equipment purchases and loan repayments. All seed customer identities are sample data.

## Deployment

The production deployment is hosted on Vercel:

**[https://ride-share-ev.vercel.app](https://ride-share-ev.vercel.app)**

To deploy from a linked checkout with the Vercel CLI:

```powershell
npx vercel --prod
```

Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in the Vercel project's production environment. Apply the Supabase migrations before serving the app.

## Access and data handling

The current deployment is a public demonstration application and does not implement user sign-in or role-based access control. Use simulated data only. Add authentication and authorization, and review data-access policies, before storing real customer information or using the application for operational business records.

Never commit service-role credentials, `.env.local`, `.vercel/` or local `.data/` files.

## Repository structure

```text
src/
├── actions/                 # Server Actions for customer, contract and finance updates
├── app/                     # App Router pages and global styles
├── components/              # Page views and shared UI
├── lib/
│   ├── calculations/        # Revenue, contribution, BEP, cash and statements
│   ├── db/                  # Supabase and local persistence
│   ├── seed/                # Deterministic demo data
│   ├── supabase/            # Supabase clients
│   ├── utils/               # Formatting and document exports
│   └── validation/          # Input schemas
└── types/                   # Shared accounting data types

supabase/
├── migrations/              # Database schema and server-role permissions
└── seed.sql                 # SQL demo dataset
```
