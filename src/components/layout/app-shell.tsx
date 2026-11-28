"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  FileText,
  BookOpenCheck,
  Calculator,
  Scale,
  Wallet,
  FileSpreadsheet,
  SlidersHorizontal,
  ShieldCheck,
  Download,
  Settings,
  ChevronLeft,
  ChevronRight,
  Bell,
  Calendar,
  Zap,
  Lock,
  Unlock,
  Menu,
  X,
  Database,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useAppContext } from "./app-context";
import { setAccessModeAction } from "@/actions/financial-actions";
import { toast } from "sonner";
import { Badge, Button } from "@/components/ui/primitives";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Customers & Contracts", href: "/customers", icon: Users, matchPrefix: ["/customers", "/contracts"] },
  { label: "Revenue Recognition", href: "/revenue", icon: BookOpenCheck },
  { label: "Contribution & BEP", href: "/contribution", icon: Calculator, matchPrefix: ["/contribution", "/break-even"] },
  { label: "Cash Budget", href: "/cash-budget", icon: Wallet },
  { label: "Financial Statements", href: "/statements", icon: FileSpreadsheet },
  { label: "Scenario Simulator", href: "/scenarios", icon: SlidersHorizontal },
  { label: "Accounting Verification", href: "/verification", icon: ShieldCheck },
  { label: "Reports & Exports", href: "/reports", icon: Download },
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
  "/reports": "Reports & Export Centre",
  "/settings": "Platform & Accounting Settings",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    financialYear,
    setFinancialYear,
    accessMode,
    setAccessMode,
    storageMode,
    notifications,
  } = useAppContext();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const segments = pathname.split("/").filter(Boolean);
  const baseRoute = `/${segments[0] ?? "dashboard"}`;
  const pageTitle = ROUTE_TITLES[baseRoute] ?? "RideShareEV";

  const handleToggleAccessMode = () => {
    const nextMode = accessMode === "editor" ? "professor_readonly" : "editor";
    startTransition(async () => {
      const res = await setAccessModeAction({ mode: nextMode });
      if (res.ok) {
        setAccessMode(nextMode);
        toast.success(
          nextMode === "professor_readonly"
            ? "Switched to Professor Read-Only View"
            : "Switched to Admin / Editor Mode"
        );
        router.refresh();
      }
    });
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#172033]">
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
          "fixed inset-y-0 left-0 z-50 flex flex-col bg-[#101827] text-slate-200 transition-all duration-200 lg:static lg:translate-x-0",
          collapsed ? "lg:w-[74px]" : "lg:w-[260px]",
          mobileOpen ? "w-[260px] translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#16A34A] text-white shadow-xs">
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
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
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
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-[#16A34A]/15 text-white border border-[#16A34A]/40"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent"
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

        {/* Sub-navigation quick links for Contracts & Break-even */}
        {!collapsed && (
          <div className="border-t border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span>Quick Views</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Link
                href="/contracts"
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs transition-colors",
                  pathname.startsWith("/contracts")
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                )}
              >
                <FileText className="h-3.5 w-3.5 text-[#0EA5E9]" />
                Contracts
              </Link>
              <Link
                href="/break-even"
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs transition-colors",
                  pathname.startsWith("/break-even")
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                )}
              >
                <Scale className="h-3.5 w-3.5 text-[#16A34A]" />
                BEP Chart
              </Link>
            </div>
            <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5 text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-300 font-medium">
                <Database className="h-3.5 w-3.5 text-[#0EA5E9]" />
                {storageMode === "supabase" ? "Supabase PostgreSQL" : "Local Persistent Store"}
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400 leading-relaxed">
                {storageMode === "supabase"
                  ? "Connected to live Supabase DB."
                  : "Persisted to local disk. Add Supabase keys in .env.local for cloud Postgres."}
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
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
            {/* Financial Year Selector */}
            <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
              <select
                aria-label="Financial Year"
                value={financialYear}
                onChange={(e) => {
                  setFinancialYear(e.target.value);
                  toast.info(`Viewing ${e.target.value}`);
                }}
                className="bg-transparent text-xs font-medium text-[#172033] focus:outline-none cursor-pointer"
              >
                <option value="FY 2025-26">FY 2025-26</option>
                <option value="FY 2026-27">FY 2026-27</option>
                <option value="FY 2027-28">FY 2027-28</option>
              </select>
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

            {/* User / Demo Profile & Access Mode Toggle */}
            <Button
              variant={accessMode === "professor_readonly" ? "outline" : "secondary"}
              size="sm"
              disabled={isPending}
              onClick={handleToggleAccessMode}
              title="Toggle between Admin Editor and Professor Read-Only Review mode"
              className="hidden md:inline-flex"
            >
              {accessMode === "professor_readonly" ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                  <span>Professor (Read-Only)</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5 text-[#16A34A]" />
                  <span>Admin / Demo Editor</span>
                </>
              )}
            </Button>
          </div>
        </header>

        {/* Read-only banner if active */}
        {accessMode === "professor_readonly" && (
          <div className="border-b border-amber-200 bg-amber-50 px-6 py-2 text-xs text-amber-800 flex items-center justify-between">
            <span>
              <strong>Professor Read-Only Mode:</strong> You are reviewing live persisted financial
              records. Data modifications are locked.
            </span>
            <button
              onClick={handleToggleAccessMode}
              className="font-semibold underline hover:text-amber-950 cursor-pointer"
            >
              Switch to Editor Mode
            </button>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
