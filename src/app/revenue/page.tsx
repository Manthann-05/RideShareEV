import { getDatabaseSnapshot } from "@/lib/db/repository";
import { RevenueClient } from "@/components/revenue/revenue-client";

export const dynamic = "force-dynamic";

export default async function RevenuePage() {
  const snapshot = await getDatabaseSnapshot();
  return (
    <RevenueClient
      contracts={snapshot.contracts}
      customers={snapshot.customers}
      cashTransactions={snapshot.cash_transactions}
    />
  );
}
