"use client";

import React, { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Save } from "lucide-react";
import { toast } from "sonner";
import type { BusinessSettings } from "@/types/accounting";
import { businessSettingsSchema } from "@/lib/validation/schemas";
import { updateBusinessSettingsAction } from "@/actions/financial-actions";
import { FINANCIAL_YEAR } from "@/lib/financial-year";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from "@/components/ui/primitives";

type SettingsFormValues = z.input<typeof businessSettingsSchema>;

export function SettingsClient({ settings }: { settings: BusinessSettings }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(businessSettingsSchema),
    defaultValues: {
      financial_year: FINANCIAL_YEAR,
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#101827]">
          Accounting Settings
        </h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Set opening balances and accounting assumptions used in financial projections.
        </p>
      </div>

      <div>
        <Card>
          <CardHeader>
            <CardTitle>Opening Balances & Accounting Parameters</CardTitle>
            <CardDescription>
              Used as the starting point for Cash Budget and Projected Financial Statements
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSaveSettings)} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-3 gap-4">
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

              <div className="grid grid-cols-1 min-[480px]:grid-cols-2 sm:grid-cols-3 gap-4">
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

              <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4">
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

      </div>
    </div>
  );
}
