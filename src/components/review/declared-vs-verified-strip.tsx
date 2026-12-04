"use client";

import { AlertTriangle, CheckCircle2, Eye, Scale, TrendingDown, TrendingUp } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { formatINR, formatRatioPercent } from "@/lib/format";
import {
  compareMetricStrings,
  computeMoneyDelta,
  countVisionPages,
  readMetricValue,
} from "@/lib/review-utils";
import type { ApplicationView, ManifestView, PolicyDetailView } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface DeclaredVsVerifiedStripProps {
  application: ApplicationView;
  keyMetrics: Record<string, string | number | null>;
  manifest: ManifestView;
  policyDetail?: PolicyDetailView;
  onInspectVisionPages?: () => void;
}

export function DeclaredVsVerifiedStrip({
  application,
  keyMetrics,
  manifest,
  policyDetail,
  onInspectVisionPages,
}: DeclaredVsVerifiedStripProps) {
  const verifiedRev = readMetricValue(keyMetrics, "verified_monthly_revenue");
  const declaredRev =
    readMetricValue(keyMetrics, "declared_monthly_revenue") ??
    application.declared_monthly_revenue;
  const revDelta = computeMoneyDelta(declaredRev, verifiedRev);

  const detectedEmi = readMetricValue(keyMetrics, "detected_emi_total");
  const declaredEmi =
    readMetricValue(keyMetrics, "declared_emi_total") ??
    application.declared_existing_emi_total;
  const proposedEmi = readMetricValue(keyMetrics, "proposed_emi");
  const emiDelta = computeMoneyDelta(declaredEmi, detectedEmi);

  const foirRatio = readMetricValue(keyMetrics, "foir_ratio");
  const foirMaxRaw = policyDetail?.content.limits?.foir_max;
  const foirMaxStr = foirMaxRaw !== undefined ? String(foirMaxRaw) : null;
  const foirCmp = compareMetricStrings(foirRatio, foirMaxStr);
  const foirExceeds = foirCmp !== null && foirCmp > 0;

  const bounceCount = readMetricValue(keyMetrics, "bounce_count");
  const negDays = readMetricValue(keyMetrics, "negative_balance_days");
  const cashRatio = readMetricValue(keyMetrics, "cash_deposit_ratio");
  const visionPages = countVisionPages(manifest);

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {/* 1. Monthly Revenue */}
      <Card>
        <CardContent className="p-4">
          <p className="text-[11px] font-semibold tracking-wider text-ink-secondary uppercase">
            Verified Monthly Revenue
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink-primary">
            {formatINR(verifiedRev)}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-ink-muted">Decl: {formatINR(declaredRev)}</span>
            {revDelta?.diffPct ? (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[11px] font-medium",
                  revDelta.direction === "below"
                    ? "bg-amber-50 text-amber-800"
                    : "bg-emerald-50 text-emerald-800",
                )}
              >
                {revDelta.direction === "below" ? (
                  <TrendingDown className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <TrendingUp className="h-3 w-3" aria-hidden="true" />
                )}
                {revDelta.diffPct}%
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* 2. Obligations / EMI */}
      <Card>
        <CardContent className="p-4">
          <p className="text-[11px] font-semibold tracking-wider text-ink-secondary uppercase">
            Detected Monthly EMIs
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink-primary">
            {formatINR(detectedEmi)}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-ink-muted">Decl: {formatINR(declaredEmi)}</span>
            {emiDelta?.direction === "above" ? (
              <span className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-red-700">
                +{formatINR(emiDelta.diffInr)}
              </span>
            ) : proposedEmi ? (
              <span className="font-mono text-[11px] text-ink-muted">
                Prop: {formatINR(proposedEmi)}
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* 3. FOIR */}
      <Card>
        <CardContent className="p-4">
          <p className="text-[11px] font-semibold tracking-wider text-ink-secondary uppercase">
            Proposed FOIR
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-lg font-bold tabular-nums",
              foirRatio === null
                ? "text-red-700"
                : foirExceeds
                  ? "text-amber-800"
                  : "text-ink-primary",
            )}
          >
            {foirRatio === null ? "Not Computable" : formatRatioPercent(foirRatio, 1)}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-ink-muted">
              {foirMaxStr ? `Limit: ${formatRatioPercent(foirMaxStr, 1)}` : "Policy ratio"}
            </span>
            {foirRatio === null ? (
              <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-800">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                Zero Income
              </span>
            ) : foirExceeds ? (
              <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                <Scale className="h-3 w-3" aria-hidden="true" />
                Exceeds Limit
              </span>
            ) : foirMaxStr ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Within Limit
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* 4. Banking Hygiene & Provenance */}
      <Card>
        <CardContent className="p-4">
          <p className="text-[11px] font-semibold tracking-wider text-ink-secondary uppercase">
            Banking Hygiene
          </p>
          <div className="mt-1 flex items-baseline gap-3">
            <p className="font-mono text-lg font-bold tabular-nums text-ink-primary">
              {bounceCount ?? "—"} <span className="text-xs font-normal text-ink-muted">bounces</span>
            </p>
            <p className="font-mono text-xs tabular-nums text-ink-secondary">
              {negDays ?? "—"} neg days
            </p>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-ink-muted">
              Cash: {formatRatioPercent(cashRatio, 1)}
            </span>
            {visionPages > 0 ? (
              <button
                type="button"
                onClick={onInspectVisionPages}
                className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-amber-900 hover:bg-amber-100"
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                {visionPages} Vision p.
              </button>
            ) : (
              <span className="font-mono text-[11px] text-ink-muted">PDF Text</span>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
