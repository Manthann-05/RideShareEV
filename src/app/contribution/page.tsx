import { getDatabaseSnapshot } from "@/lib/db/repository";
import { ContributionBepClient } from "@/components/contribution/contribution-bep-client";

export const dynamic = "force-dynamic";

export default async function ContributionPage() {
  const snapshot = await getDatabaseSnapshot();
  return <ContributionBepClient snapshot={snapshot} mode="contribution" />;
}
