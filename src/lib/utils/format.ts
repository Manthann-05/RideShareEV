import Decimal from "decimal.js";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP });

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrCompactFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatINR(value: number | string | Decimal | null | undefined): string {
  const num = value instanceof Decimal ? value.toNumber() : Number(value ?? 0);
  if (!Number.isFinite(num)) return "₹0.00";
  return inrFormatter.format(num);
}

export function formatINRCompact(value: number | string | Decimal | null | undefined): string {
  const num = value instanceof Decimal ? value.toNumber() : Number(value ?? 0);
  if (!Number.isFinite(num)) return "₹0";
  return inrCompactFormatter.format(num);
}

export function formatPercent(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "0.00%";
  return `${value.toFixed(decimals)}%`;
}

export function formatIndianDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatMonthLabel(periodMonth: string): string {
  // periodMonth: "YYYY-MM"
  const [y, m] = periodMonth.split("-").map(Number);
  if (!y || !m) return periodMonth;
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

export function getFinancialYearMonths(fy: string): string[] {
  // Expects "FY 2026-27" -> ["2026-04", ..., "2027-03"]
  const match = fy.match(/(\d{4})/);
  const startYear = match ? Number(match[1]) : 2026;
  const months: string[] = [];
  for (let i = 0; i < 12; i++) {
    const monthIndex = (3 + i) % 12; // 3 = April (0-indexed)
    const year = monthIndex >= 3 ? startYear : startYear + 1;
    const mm = String(monthIndex + 1).padStart(2, "0");
    months.push(`${year}-${mm}`);
  }
  return months;
}

export function getFinancialYearRange(fy: string): { start: string; end: string } {
  const months = getFinancialYearMonths(fy);
  const start = `${months[0]}-01`;
  const [endY, endM] = months[11].split("-").map(Number);
  const lastDay = new Date(endY, endM, 0).getDate();
  const end = `${months[11]}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

export function round2(val: Decimal.Value): number {
  return new Decimal(val || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}
