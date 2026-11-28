import { getDatabaseSnapshot } from "@/lib/db/repository";
import { StatementsClient } from "@/components/statements/statements-client";

export const dynamic = "force-dynamic";

export default async function StatementsPage() {
  const snapshot = await getDatabaseSnapshot();
  return <StatementsClient snapshot={snapshot} />;
}
