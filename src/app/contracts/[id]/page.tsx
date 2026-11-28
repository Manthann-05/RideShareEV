import { notFound } from "next/navigation";
import { getDatabaseSnapshot } from "@/lib/db/repository";
import { ContractDetailClient } from "@/components/contracts/contract-detail-client";

export const dynamic = "force-dynamic";

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const snapshot = await getDatabaseSnapshot();
  const contract = snapshot.contracts.find((c) => c.id === id);
  if (!contract) {
    notFound();
  }
  const customer = snapshot.customers.find((c) => c.id === contract.customer_id);

  return (
    <ContractDetailClient
      contract={contract}
      customer={customer}
      cashTransactions={snapshot.cash_transactions}
    />
  );
}
