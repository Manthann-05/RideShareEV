"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Database, RefreshCw, Download, Shield, Save } from "lucide-react";
import { toast } from "sonner";
import type { BusinessSettings } from "@/types/accounting";
import { businessSettingsSchema } from "@/lib/validation/schemas";
import {
  loadDemoDataAction,
  resetDemoDataAction,
  setAccessModeAction,
  updateBusinessSettingsAction,
} from "@/actions/financial-actions";
import { useAppContext } from "@/components/layout/app-context";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Modal,
  ModalContent,
} from "@/components/ui/primitives";

type SettingsFormValues = z.input<typeof businessSettingsSchema>;

export function SettingsClient({ settings }: { settings: BusinessSettings }) {
  const router = useRouter();
  const { accessMode, setAccessMode, storageMode } = useAppContext();
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState("");
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(businessSettingsSchema),
    defaultValues: {
      financial_year: settings.financial_year,
      opening_cash: settings.opening_cash,
      opening_ppe: settings.opening_ppe,
      opening_other_current_assets: settings.opening_other_current_assets,
      opening_share_capital: settings.opening_share_capital,
      opening_retained_earnings: settings.opening_retained_earnings,
      opening_loans: settings.opening_loans,
      depreciation_rate_pct: settings.depreciation_rate_pct,
      tax_rate_pct: settings.tax_rate_pct,
      interest_rate_pct: settings.interest_rate_pct,
      min_cash_alert_threshold: settings.min_cash_alert_threshold,
    },
  });

  const onSaveSettings = (values: SettingsFormValues) => {
    startTransition(async () => {
      try {
        const res = await updateBusinessSettingsAction(values);
        if (!res.ok) {
          toast.error(res.error || "Failed to update settings");
          return;
        }
        toast.success("Opening balances & accounting parameters updated");
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to save settings");
      }
    });
  };

  const handleLoadDemo = () => {
    startTransition(async () => {
      try {
        const res = await loadDemoDataAction();
        toast.success(
          `Loaded demo dataset safely (${res.insertedCustomers} new customers, ${res.insertedContracts} new contracts)`
        );
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to load demo data");
      }
    });
  };

  const handleResetDemo = () => {
    startTransition(async () => {
      try {
        await resetDemoDataAction();
        toast.success("Demo dataset reset to clean simulated baseline (custom records preserved)");
        setResetModalOpen(false);
        router.refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Reset failed");
      }
    });
  };

  const handleUnlockEditor = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await setAccessModeAction({ mode: "editor", passcode: adminPasscode });
      if (!res.ok) {
        toast.error(res.error || "Invalid passcode");
        return;
      }
      setAccessMode("editor");
      toast.success("Admin / Editor mode unlocked");
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#101827]">
          Platform, Accounting & Demo Settings
        </h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Configure opening Balance Sheet ledgers, depreciation/tax rates, access control, and
          demonstration dataset management.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Opening Balances & Rates */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Opening Balances & Accounting Parameters</CardTitle>
            <CardDescription>
              Used as the starting point for Cash Budget and Projected Financial Statements
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSaveSettings)} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="opening_cash">Opening Cash (₹)</Label>
                  <Input id="opening_cash" type="number" {...register("opening_cash")} />
                  {errors.opening_cash && (
                    <p className="text-red-600 mt-1">{errors.opening_cash.message}</p>
                  )}
                </div>
                <div>
                  <Label htmlFor="opening_ppe">Opening PPE (₹)</Label>
                  <Input id="opening_ppe" type="number" {...register("opening_ppe")} />
                </div>
                <div>
                  <Label htmlFor="opening_other_current_assets">Other Current Assets (₹)</Label>
                  <Input
                    id="opening_other_current_assets"
                    type="number"
                    {...register("opening_other_current_assets")}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="opening_share_capital">Opening Share Capital (₹)</Label>
                  <Input
                    id="opening_share_capital"
                    type="number"
                    {...register("opening_share_capital")}
                  />
                </div>
                <div>
                  <Label htmlFor="opening_retained_earnings">Opening Retained Earnings (₹)</Label>
                  <Input
                    id="opening_retained_earnings"
                    type="number"
                    {...register("opening_retained_earnings")}
                  />
                </div>
                <div>
                  <Label htmlFor="opening_loans">Opening Term Loans (₹)</Label>
                  <Input id="opening_loans" type="number" {...register("opening_loans")} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <Label htmlFor="depreciation_rate_pct">Depreciation Rate (% p.a.)</Label>
                  <Input
                    id="depreciation_rate_pct"
                    type="number"
                    step="0.5"
                    {...register("depreciation_rate_pct")}
                  />
                </div>
                <div>
                  <Label htmlFor="interest_rate_pct">Loan Interest (% p.a.)</Label>
                  <Input
                    id="interest_rate_pct"
                    type="number"
                    step="0.5"
                    {...register("interest_rate_pct")}
                  />
                </div>
                <div>
                  <Label htmlFor="tax_rate_pct">Tax Rate (%)</Label>
                  <Input id="tax_rate_pct" type="number" step="0.5" {...register("tax_rate_pct")} />
                </div>
                <div>
                  <Label htmlFor="min_cash_alert_threshold">Cash Alert Threshold (₹)</Label>
                  <Input
                    id="min_cash_alert_threshold"
                    type="number"
                    {...register("min_cash_alert_threshold")}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary" disabled={isPending}>
                  <Save className="h-3.5 w-3.5" />
                  {isPending ? "Saving..." : "Save Accounting Settings"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Right Column: Demo Data + Access Mode + Storage */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#0EA5E9]" />
                Demo Dataset Controls
              </CardTitle>
              <CardDescription>
                30 customers, 30 contracts (24 active, 3 cancelled, 3 completed), 48+ expenses,
                60+ cash transactions
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg border p-2.5 bg-slate-50">
                <span>Storage Backend</span>
                <Badge variant={storageMode === "supabase" ? "success" : "info"}>
                  {storageMode === "supabase" ? "Supabase PostgreSQL" : "Local Persistent File"}
                </Badge>
              </div>
              <Button
                variant="outline"
                className="w-full"
                disabled={isPending}
                onClick={handleLoadDemo}
              >
                <Download className="h-3.5 w-3.5 text-[#16A34A]" />
                Load Demo Data (No Duplicates)
              </Button>
              <Button
                variant="danger"
                className="w-full"
                disabled={isPending}
                onClick={() => setResetModalOpen(true)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset Demo Data
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#16A34A]" />
                Access & Demonstration Mode
              </CardTitle>
              <CardDescription>
                Professor review defaults to safe read-only inspection; Admin mode enables writes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span>Current Mode:</span>
                <Badge variant={accessMode === "editor" ? "success" : "warning"}>
                  {accessMode === "editor" ? "Admin / Demo Editor" : "Professor Read-Only"}
                </Badge>
              </div>
              {accessMode === "professor_readonly" ? (
                <form onSubmit={handleUnlockEditor} className="space-y-2">
                  <Label htmlFor="passcode">Admin Passcode (demo: rideshare2026)</Label>
                  <Input
                    id="passcode"
                    type="password"
                    placeholder="Enter passcode..."
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                  />
                  <Button type="submit" variant="primary" size="sm" className="w-full">
                    Unlock Editor Mode
                  </Button>
                </form>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={async () => {
                    await setAccessModeAction({ mode: "professor_readonly" });
                    setAccessMode("professor_readonly");
                    toast.success("Switched to Professor Read-Only Mode");
                    router.refresh();
                  }}
                >
                  Switch to Professor Read-Only Mode
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Reset Demo Confirmation Modal */}
      <Modal open={resetModalOpen} onOpenChange={setResetModalOpen}>
        <ModalContent title="Confirm Reset Demo Data">
          <p className="text-xs text-[#64748B] mb-4">
            This will restore all designated simulated demo records (30 customers, 30 contracts,
            schedules, expenses, and cash transactions) back to their baseline state. Any custom
            records you manually added will be preserved.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" disabled={isPending} onClick={handleResetDemo}>
              {isPending ? "Resetting..." : "Confirm Reset Demo Data"}
            </Button>
          </div>
        </ModalContent>
      </Modal>
    </div>
  );
}
