"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  BookOpenCheck,
  Calculator,
  Wallet,
  FileSpreadsheet,
  SlidersHorizontal,
  ShieldCheck,
  Settings,
  ChevronLeft,
  ChevronRight,
  Bell,
  Calendar,
  Zap,
  Menu,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useAppContext } from "./app-context";
import { Badge } from "@/components/ui/primitives";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Customers & Contracts", href: "/customers", icon: Users, matchPrefix: ["/customers", "/contracts"] },
  { label: "Revenue Recognition", href: "/revenue", icon: BookOpenCheck },
  { label: "Contribution & BEP", href: "/contribution", icon: Calculator, matchPrefix: ["/contribution", "/break-even"] },
  { label: "Cash Budget", href: "/cash-budget", icon: Wallet },
  { label: "Financial Statements", href: "/statements", icon: FileSpreadsheet },
  { label: "Scenario Simulator", href: "/scenarios", icon: SlidersHorizontal },
  { label: "Accounting Verification", href: "/verification", icon: ShieldCheck },
  { label: "Settings", href: "/settings", icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Executive Financial Dashboard",
  "/customers": "Customers & Subscriptions",
  "/contracts": "Contract Register & Ind AS 115",
  "/revenue": "Ind AS 115 Revenue Recognition",
  "/contribution": "Contribution & Break-Even Analysis",
  "/break-even": "Break-Even & Cost-Volume-Profit Analysis",
  "/cash-budget": "Monthly & Annual Cash Budget",
  "/statements": "Projected Financial Statements",
  "/scenarios": "Financial Scenario Simulator",
  "/verification": "Accounting Verification & Audit",
  "/settings": "Platform & Accounting Settings",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    financialYear,
    notifications,
  } = useAppContext();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const segments = pathname.split("/").filter(Boolean);
  const baseRoute = `/${segments[0] ?? "dashboard"}`;
  const pageTitle = ROUTE_TITLES[baseRoute] ?? "RideShareEV";

  return (
    <div className="flex h-dvh min-h-[100svh] min-w-[320px] overflow-hidden bg-[#F3F6FB] text-[#172033]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex h-dvh flex-col border-r border-slate-800/80 bg-gradient-to-b from-[#101827] to-[#0B1220] text-slate-200 shadow-2xl shadow-slate-950/15 transition-all duration-200 lg:static lg:shrink-0 lg:translate-x-0 lg:shadow-none",
          collapsed ? "lg:w-[74px]" : "lg:w-[260px]",
          mobileOpen ? "w-[260px] translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-slate-800/80 px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white shadow-[0_6px_18px_rgba(22,163,74,0.24)]">
              <Zap className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-white">
                  RideShare<span className="text-[#16A34A]">EV</span>
                </div>
                <div className="truncate text-[10px] text-slate-400">
                  Financial Intelligence
                </div>
              </div>
            )}
          </Link>

          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>

          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-md p-1 text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchPrefix
              ? item.matchPrefix.some((p) => pathname.startsWith(p))
              : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-medium transition-all duration-150",
                  isActive
                    ? "border border-[#16A34A]/35 bg-[#16A34A]/15 text-white shadow-[inset_3px_0_0_#16A34A]"
                    : "border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isActive ? "text-[#16A34A]" : "text-slate-400"
                  )}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

      </aside>

      {/* Main Column */}
      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-[68px] shrink-0 items-center justify-between border-b border-[#E2E8F0]/90 bg-white/90 px-4 shadow-[0_1px_3px_rgba(16,24,39,0.035)] backdrop-blur-xl sm:h-[72px] sm:px-7">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-[#E2E8F0] p-2 text-[#64748B] hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="min-w-0">
              {/* Breadcrumb */}
              <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                <Link href="/dashboard" className="hover:text-[#172033]">
                  RideShareEV
                </Link>
                {segments.map((seg, idx) => {
                  const href = `/${segments.slice(0, idx + 1).join("/")}`;
                  const label = seg.replace(/-/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());
                  return (
                    <React.Fragment key={href}>
                      <span>/</span>
                      <Link
                        href={href}
                        className={cn(
                          "truncate max-w-[160px]",
                          idx === segments.length - 1
                            ? "font-medium text-[#172033]"
                            : "hover:text-[#172033]"
                        )}
                      >
                        {label}
                      </Link>
                    </React.Fragment>
                  );
                })}
              </div>
              <h1 className="truncate text-sm sm:text-base font-semibold text-[#101827]">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Financial Year */}
            <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
              <span aria-label="Financial Year" className="text-xs font-medium text-[#172033]">
                {financialYear}
              </span>
            </div>

            {/* Notification Area */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:bg-slate-50 hover:text-[#172033] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0EA5E9] text-[10px] font-bold text-white">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-lg z-50">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2 mb-2">
                    <span className="text-xs font-semibold text-[#172033]">
                      Accounting & Cash Alerts
                    </span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#64748B] hover:text-[#172033]"
                    >
                      Close
                    </button>
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#64748B]">
                        All checks green. No active alerts.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.href || "/dashboard"}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg border border-[#E2E8F0] p-2.5 hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#172033]">
                              {n.title}
                            </span>
                            <Badge
                              variant={
                                n.severity === "warning"
                                  ? "warning"
                                  : n.severity === "success"
                                  ? "success"
                                  : "info"
                              }
                            >
                              {n.severity}
                            </Badge>
                          </div>
                          <p className="mt-1 text-[11px] text-[#64748B]">{n.detail}</p>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:px-9">{children}</main>
      </div>
    </div>
  );
}
