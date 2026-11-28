import { getDatabaseSnapshot } from "@/lib/db/repository";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const snapshot = await getDatabaseSnapshot();
  return <DashboardClient snapshot={snapshot} />;
}
