import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-3">
      <h2 className="text-2xl font-bold text-[#101827]">Page Not Found</h2>
      <p className="text-sm text-[#64748B] max-w-md">
        The requested financial record or route does not exist in RideShareEV.
      </p>
      <Link
        href="/dashboard"
        className="inline-flex items-center justify-center rounded-lg bg-[#101827] px-4 py-2 text-sm font-medium text-white hover:bg-[#1e293b]"
      >
        Return to Dashboard
      </Link>
    </div>
  );
}
