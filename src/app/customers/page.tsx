import { getDatabaseSnapshot } from "@/lib/db/repository";
import { CustomersClient } from "@/components/customers/customers-client";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const snapshot = await getDatabaseSnapshot();
  return (
    <CustomersClient
      customers={snapshot.customers}
      contracts={snapshot.contracts}
      cashTransactions={snapshot.cash_transactions}
    />
  );
}
