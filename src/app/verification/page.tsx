import { getDatabaseSnapshot } from "@/lib/db/repository";
import { VerificationClient } from "@/components/verification/verification-client";

export const dynamic = "force-dynamic";

export default async function VerificationPage() {
  const snapshot = await getDatabaseSnapshot();
  return <VerificationClient snapshot={snapshot} />;
}
