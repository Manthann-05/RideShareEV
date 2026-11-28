import { Suspense } from "react";
import { getDatabaseSnapshot } from "@/lib/db/repository";
import { ContractsClient } from "@/components/contracts/contracts-client";
import { PageLoadingSkeleton } from "@/components/ui/loading-skeleton";

export const dynamic = "force-dynamic";

export default async function ContractsPage() {
  const snapshot = await getDatabaseSnapshot();
  return (
    <Suspense fallback={<PageLoadingSkeleton />}>
      <ContractsClient contracts={snapshot.contracts} customers={snapshot.customers} />
    </Suspense>
  );
}
