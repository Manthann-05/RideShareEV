import { getDatabaseSnapshot } from "@/lib/db/repository";
import { CashBudgetClient } from "@/components/cash-budget/cash-budget-client";

export const dynamic = "force-dynamic";

export default async function CashBudgetPage() {
  const snapshot = await getDatabaseSnapshot();
  return (
    <CashBudgetClient
      transactions={snapshot.cash_transactions}
      customers={snapshot.customers}
      contracts={snapshot.contracts}
      openingCash={snapshot.business_settings.opening_cash}
      minThreshold={snapshot.business_settings.min_cash_alert_threshold}
    />
  );
}
