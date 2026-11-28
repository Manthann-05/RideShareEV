import { getDatabaseSnapshot } from "@/lib/db/repository";
import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const snapshot = await getDatabaseSnapshot();
  return <SettingsClient settings={snapshot.business_settings} />;
}
