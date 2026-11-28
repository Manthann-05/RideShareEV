import { getDatabaseSnapshot } from "@/lib/db/repository";
import { ScenariosClient } from "@/components/scenarios/scenarios-client";

export const dynamic = "force-dynamic";

export default async function ScenariosPage() {
  const snapshot = await getDatabaseSnapshot();
  return <ScenariosClient snapshot={snapshot} />;
}
