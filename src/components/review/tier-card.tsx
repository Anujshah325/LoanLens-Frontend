"use client";

import { ExternalLink, Layers, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RiskTierBadge } from "@/components/ui/status-pills";
import { formatRatioPercent } from "@/lib/format";
import { readMetricValue } from "@/lib/review-utils";
import type { AnalysisRunInfo, PolicyDetailView, TierReason } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface TierCardProps {
  riskTier?: number | null;
  tierReasons?: TierReason[];
  analysisRun?: AnalysisRunInfo | null;
  policyDetail?: PolicyDetailView;
  keyMetrics?: Record<string, string | number | null>;
  onSelectFindings?: () => void;
  extensionSlot?: ReactNode;
  isLoading?: boolean;
}

const TIER_DESCRIPTION: Record<number, { headline: string; tone: string }> = {
  1: {
    headline: "Low Risk · Clean Policy Fit",
    tone: "border-emerald-200 bg-emerald-50/40",
  },
  2: {
    headline: "Moderate Risk · Standard Review",
    tone: "border-sky-200 bg-sky-50/40",
  },
  3: {
    headline: "Elevated Risk · Senior Scrutiny Recommended",
    tone: "border-amber-200 bg-amber-50/40",
  },
  4: {
    headline: "Critical Risk · Escalation or Decline Threshold",
    tone: "border-red-200 bg-red-50/40",
  },
};

function getDriverBadgeClass(driverType: string): string {
  const upper = driverType.toUpperCase();
  if (upper.includes("SYSTEM")) {
    return "border-red-300 bg-red-50 text-red-900";
  }
  if (upper.includes("SEVERITY")) {
    return "border-amber-300 bg-amber-50 text-amber-900";
  }
  return "border-sky-200 bg-sky-50 text-sky-900";
}

function formatTierReasonLabel(reason: TierReason): {
  kind: string;
  code: string;
  detail: string;
} {
  const rec = reason as unknown as Record<string, unknown>;
  const kind = String(reason.source ?? rec.driver_type ?? rec.kind ?? "RULE");
  const code = String(reason.ref ?? rec.rule_id ?? rec.finding_code ?? rec.code ?? "TIER_FLOOR");
  const rawDetail = rec.summary ?? rec.reason ?? rec.description;
  const detail = rawDetail
    ? String(rawDetail)
    : `Enforces minimum Risk Tier ${reason.tier} floor via ${kind.toLowerCase()} trigger (${code}).`;
  return { kind, code, detail };
}

export function TierCard({
  riskTier,
  tierReasons,
  analysisRun,
  policyDetail,
  keyMetrics,
  onSelectFindings,
  extensionSlot,
  isLoading = false,
}: TierCardProps) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-5">
          <div className="h-32 animate-pulse rounded bg-slate-100" />
        </CardContent>
      </Card>
    );
  }

  const tier = riskTier ?? null;
  const meta = tier ? TIER_DESCRIPTION[tier] : undefined;
  const reasons = tierReasons ?? [];
  const profileKey = analysisRun?.policy_profile_key ?? policyDetail?.profile_key;
  const profileVersion = analysisRun?.policy_version ?? policyDetail?.version;
  const slaHours =
    tier && policyDetail?.content.review.sla_hours_by_tier
      ? policyDetail.content.review.sla_hours_by_tier[String(tier) as "1" | "2" | "3" | "4"]
      : undefined;
  const commentsFloor = policyDetail?.content.review.comments_required_from_tier;
  const commentRequired = tier !== null && commentsFloor !== undefined && tier >= commentsFloor;

  const gstToBank = readMetricValue(keyMetrics ?? {}, "gst_to_bank_ratio");
  const itrToGst = readMetricValue(keyMetrics ?? {}, "itr_to_gst_annual_ratio");
  const dscr = readMetricValue(keyMetrics ?? {}, "dscr");
  const maxDpd = readMetricValue(keyMetrics ?? {}, "bureau_max_dpd_12m");
  const hasPhase23 =
    gstToBank !== null || itrToGst !== null || dscr !== null || maxDpd !== null;

  return (
    <Card className={cn("overflow-hidden", meta?.tone)}>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2 bg-surface/80">
        <div className="flex items-center gap-2.5">
          <RiskTierBadge tier={tier} />
          <div>
            <CardTitle>{meta?.headline ?? "Risk Tier Pending"}</CardTitle>
            <p className="text-xs text-ink-secondary">
              {slaHours !== undefined ? `Review SLA: ${slaHours}h · ` : ""}
              {commentRequired
                ? `Decision rationale mandatory (Tier ≥ ${commentsFloor})`
                : "Computed deterministically from findings & policy floor rules"}
            </p>
          </div>
        </div>
        {profileKey ? (
          <Link
            href={
              profileVersion
                ? `/policies/${encodeURIComponent(profileKey)}?version=${encodeURIComponent(profileVersion)}`
                : `/policies/${encodeURIComponent(profileKey)}`
            }
            className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface px-2.5 py-1 font-mono text-xs text-ink-secondary hover:border-slate-300 hover:text-ink-primary"
          >
            <span>
              {profileKey}
              {profileVersion ? ` v${profileVersion}` : ""}
            </span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4 bg-surface">
        {reasons.length === 0 ? (
          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2.5 text-xs text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>No elevated risk drivers or severity floors triggered in this run.</span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                Tier Drivers ({reasons.length})
              </p>
              {onSelectFindings ? (
                <button
                  type="button"
                  onClick={onSelectFindings}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  Inspect all findings →
                </button>
              ) : null}
            </div>
            <ul className="space-y-2">
              {reasons.map((reason, idx) => {
                const parsed = formatTierReasonLabel(reason);
                return (
                  <li
                    key={`${parsed.code}-${idx}`}
                    className="flex items-start justify-between gap-3 rounded-md border border-border-subtle bg-slate-50/60 px-3 py-2"
                  >
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                        aria-hidden="true"
                      />
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "inline-flex rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase",
                              getDriverBadgeClass(parsed.kind),
                            )}
                          >
                            {parsed.kind}
                          </span>
                          <span className="font-mono text-xs font-medium text-ink-primary">
                            {parsed.code}
                          </span>
                        </div>
                        <p className="text-xs text-ink-secondary">{parsed.detail}</p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {hasPhase23 || extensionSlot ? (
          <div className="border-t border-border-subtle pt-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cross-Document & Bureau Signals</span>
            </div>
            {hasPhase23 ? (
              <div className="grid gap-2 sm:grid-cols-4">
                {gstToBank !== null ? (
                  <div className="rounded border border-border-subtle bg-slate-50 px-2.5 py-1.5">
                    <p className="text-[11px] text-ink-secondary">GST / Bank Ratio</p>
                    <p className="font-mono text-xs font-semibold text-ink-primary">
                      {formatRatioPercent(gstToBank, 1)}
                    </p>
                  </div>
                ) : null}
                {itrToGst !== null ? (
                  <div className="rounded border border-border-subtle bg-slate-50 px-2.5 py-1.5">
                    <p className="text-[11px] text-ink-secondary">ITR / GST Ratio</p>
                    <p className="font-mono text-xs font-semibold text-ink-primary">
                      {formatRatioPercent(itrToGst, 1)}
                    </p>
                  </div>
                ) : null}
                {dscr !== null ? (
                  <div className="rounded border border-border-subtle bg-slate-50 px-2.5 py-1.5">
                    <p className="text-[11px] text-ink-secondary">DSCR</p>
                    <p className="font-mono text-xs font-semibold text-ink-primary">{dscr}x</p>
                  </div>
                ) : null}
                {maxDpd !== null ? (
                  <div className="rounded border border-border-subtle bg-slate-50 px-2.5 py-1.5">
                    <p className="text-[11px] text-ink-secondary">Max DPD (12m)</p>
                    <p className="font-mono text-xs font-semibold text-ink-primary">
                      {maxDpd} days
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}
            {extensionSlot}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
