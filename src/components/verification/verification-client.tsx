"use client";

import React, { useMemo } from "react";
import { CheckCircle2, AlertTriangle, MinusCircle, ShieldCheck } from "lucide-react";
import type { DatabaseSnapshot } from "@/types/accounting";
import { useAppContext } from "@/components/layout/app-context";
import { getFinancialYearMonths } from "@/lib/utils/format";
import { runAccountingVerification } from "@/lib/calculations/verification";
import { KpiCard } from "@/components/ui/kpi-card";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/primitives";

export function VerificationClient({ snapshot }: { snapshot: DatabaseSnapshot }) {
  const { financialYear } = useAppContext();
  const fyMonths = useMemo(() => getFinancialYearMonths(financialYear), [financialYear]);

  const checks = useMemo(
    () => runAccountingVerification(snapshot, fyMonths),
    [snapshot, fyMonths]
  );

  const verifiedCount = checks.filter((c) => c.status === "verified").length;
  const attentionCount = checks.filter((c) => c.status === "needs_attention").length;
  const naCount = checks.filter((c) => c.status === "not_applicable").length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[#101827]">
          Accounting Verification & Audit Centre — {financialYear}
        </h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Automated reconciliation checks across Ind AS 115 revenue allocation, deferred revenue,
          marginal contribution, break-even math, cash roll-forward, and Balance Sheet equality.
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <KpiCard
          title="Total Checks"
          value={String(checks.length)}
          icon={ShieldCheck}
          accent="navy"
        />
        <KpiCard
          title="Verified"
          value={String(verifiedCount)}
          subtitle="Reconciled accurately"
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          title="Needs Attention"
          value={String(attentionCount)}
          subtitle="Variances or alerts"
          icon={AlertTriangle}
          accent={attentionCount > 0 ? "red" : "navy"}
        />
        <KpiCard
          title="Not Applicable"
          value={String(naCount)}
          subtitle="Incomplete source data"
          icon={MinusCircle}
          accent="amber"
        />
      </div>

      {/* 7 Detailed Check Cards */}
      <div className="space-y-4">
        {checks.map((chk) => (
          <Card key={chk.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#101827] text-[11px] font-bold text-white">
                    {chk.number}
                  </span>
                  <CardTitle>{chk.title}</CardTitle>
                  <Badge variant="neutral">{chk.module}</Badge>
                </div>
                <CardDescription className="mt-1">{chk.explanation}</CardDescription>
              </div>
              <Badge
                variant={
                  chk.status === "verified"
                    ? "success"
                    : chk.status === "needs_attention"
                    ? "danger"
                    : "warning"
                }
                className="shrink-0"
              >
                {chk.status === "verified"
                  ? "Verified"
                  : chk.status === "needs_attention"
                  ? "Needs Attention"
                  : "Not Applicable"}
              </Badge>
            </CardHeader>

            <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
              <div className="rounded-lg bg-slate-50 border p-3">
                <div className="text-[10px] font-semibold uppercase text-[#64748B]">
                  Accounting Formula
                </div>
                <div className="mt-1 font-mono text-[11px] text-[#101827]">{chk.formula}</div>
              </div>
              <div className="rounded-lg bg-slate-50 border p-3">
                <div className="text-[10px] font-semibold uppercase text-[#64748B]">
                  Input Values
                </div>
                <div className="mt-1 text-[#172033]">{chk.inputsSummary}</div>
              </div>
              <div className="rounded-lg bg-slate-50 border p-3">
                <div className="text-[10px] font-semibold uppercase text-[#64748B]">
                  Calculation
                </div>
                <div className="mt-1 text-[#172033]">{chk.calculationDetail}</div>
              </div>
              <div className="rounded-lg bg-slate-50 border p-3 tabular-nums">
                <div className="text-[10px] font-semibold uppercase text-[#64748B]">
                  Expected Result
                </div>
                <div className="mt-1 font-bold text-[#101827]">{chk.expectedResult}</div>
              </div>
              <div className="rounded-lg bg-slate-50 border p-3 tabular-nums">
                <div className="text-[10px] font-semibold uppercase text-[#64748B]">
                  Actual Result
                </div>
                <div
                  className={`mt-1 font-bold ${
                    chk.status === "verified"
                      ? "text-[#16A34A]"
                      : chk.status === "needs_attention"
                      ? "text-red-600"
                      : "text-amber-700"
                  }`}
                >
                  {chk.actualResult}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
