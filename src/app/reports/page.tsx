import { getDatabaseSnapshot } from "@/lib/db/repository";
import { ReportsClient } from "@/components/reports/reports-client";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const snapshot = await getDatabaseSnapshot();
  return <ReportsClient snapshot={snapshot} />;
}
