"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = "navy",
  href,
  badge,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon?: LucideIcon;
  accent?: "navy" | "emerald" | "sky" | "amber" | "red";
  href?: string;
  badge?: string;
}) {
  const accentColors = {
    navy: "bg-slate-100 text-[#101827]",
    emerald: "bg-emerald-50 text-[#16A34A]",
    sky: "bg-sky-50 text-[#0EA5E9]",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
  };

  const inner = (
    <div
      className={cn(
        "group relative h-full rounded-2xl border border-[#E2E8F0]/90 bg-white p-4 shadow-[0_3px_12px_rgba(16,24,39,0.035)] transition-all duration-200 sm:p-5",
        href && "cursor-pointer hover:-translate-y-0.5 hover:border-[#0EA5E9]/45 hover:shadow-[0_10px_28px_rgba(16,24,39,0.09)]"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] font-medium leading-snug text-[#64748B] sm:text-[13px]">{title}</span>
        {Icon && (
          <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", accentColors[accent])}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <div className="text-xl font-bold tracking-tight text-[#101827] tabular-nums sm:text-[1.4rem]">
          {value}
        </div>
        {href && (
          <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-[#0EA5E9] transition-colors shrink-0" />
        )}
      </div>
      {(subtitle || badge) && (
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] leading-snug text-[#64748B]">
          <span className="truncate">{subtitle}</span>
          {badge && (
            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-[#172033]">
              {badge}
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (href) {
    return <Link href={href}>{inner}</Link>;
  }
  return inner;
}
