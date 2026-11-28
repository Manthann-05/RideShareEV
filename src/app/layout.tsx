import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import { Toaster } from "sonner";
import "./globals.css";
import { getDatabaseSnapshot, getStorageMode } from "@/lib/db/repository";
import { getFinancialYearMonths } from "@/lib/utils/format";
import { buildCashBudget } from "@/lib/calculations/cash-budget";
import { runAccountingVerification } from "@/lib/calculations/verification";
import { AppProvider, type AppNotification } from "@/components/layout/app-context";
import { AppShell } from "@/components/layout/app-shell";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "RideShareEV — Subscription Revenue, Cost & Cash Management",
  description:
    "Powering Smarter Mobility Through Financial Intelligence. Ind AS 115 Revenue Recognition, Marginal Costing, Cash Budgeting & Financial Statements.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const snapshot = await getDatabaseSnapshot();
  const storageMode = getStorageMode();
  const cookieStore = await cookies();
  const accessMode =
    cookieStore.get("rideshareev_access_mode")?.value === "professor_readonly"
      ? "professor_readonly"
      : "editor";

  const fy = snapshot.business_settings.financial_year || "FY 2026-27";
  const fyMonths = getFinancialYearMonths(fy);
  const cashBudget = buildCashBudget(
    snapshot.business_settings.opening_cash,
    snapshot.cash_transactions,
    fyMonths,
    snapshot.business_settings.min_cash_alert_threshold
  );
  const checks = runAccountingVerification(snapshot, fyMonths);
  const failedChecks = checks.filter((c) => c.status === "needs_attention");

  const notifications: AppNotification[] = [];
  if (cashBudget.shortageMonths.length > 0) {
    notifications.push({
      id: "notif-cash-alert",
      title: "Cash Balance Alert",
      detail: `${cashBudget.shortageMonths.length} month(s) fall below ₹${snapshot.business_settings.min_cash_alert_threshold.toLocaleString("en-IN")} threshold.`,
      severity: "warning",
      href: "/cash-budget",
    });
  }
  if (failedChecks.length > 0) {
    notifications.push({
      id: "notif-verif",
      title: "Accounting Checks Need Attention",
      detail: `${failedChecks.length} verification check(s) require review.`,
      severity: "warning",
      href: "/verification",
    });
  } else {
    notifications.push({
      id: "notif-verif-ok",
      title: "All Accounting Checks Verified",
      detail: "Ind AS 115, BEP, Cash Budget & Balance Sheet reconcile cleanly.",
      severity: "success",
      href: "/verification",
    });
  }

  return (
    <html lang="en">
      <body className={inter.className}>
        <AppProvider
          initialFinancialYear={fy}
          initialAccessMode={accessMode}
          storageMode={storageMode}
          notifications={notifications}
        >
          <AppShell>{children}</AppShell>
          <Toaster position="top-right" richColors closeButton />
        </AppProvider>
      </body>
    </html>
  );
}
