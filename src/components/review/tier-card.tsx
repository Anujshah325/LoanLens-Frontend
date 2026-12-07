"use client";

import { ExternalLink, Layers, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RiskTierBadge } from "@/components/ui/status-pills";
import { formatRatioPercent } from "@/lib/format";
import { severityLabel } from "@/lib/labels";
import { formatDocTypeLabel } from "@/lib/policy-utils";
import { readMetricValue } from "@/lib/review-utils";
import type { AnalysisRunInfo, FindingView, PolicyDetailView, TierReason } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface TierCardProps {
  riskTier?: number | null;
  tierReasons?: TierReason[];
  analysisRun?: AnalysisRunInfo | null;
  policyDetail?: PolicyDetailView;
  keyMetrics?: Record<string, string | number | null>;
  /** Findings of the same run: used to explain each tier reason in plain language. */
  findings?: readonly FindingView[];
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

const SEVERITY_BADGE: Record<string, string> = {
  CRITICAL: "border-red-300 bg-red-50 text-red-900",
  HIGH: "border-amber-300 bg-amber-50 text-amber-900",
  MEDIUM: "border-sky-200 bg-sky-50 text-sky-900",
  LOW: "border-slate-200 bg-slate-100 text-slate-700",
};

export interface TierDriver {
  key: string;
  code: string;
  tier: number;
  badge: string;
  badgeClass: string;
  title: string;
  detail: string;
}

/**
 * Turn raw tier reasons (`{source, ref, tier}`) into readable drivers: one entry per code
 * (repeats are merged), titled with the finding's own wording or the policy rule's description.
 */
export function buildTierDrivers(
  reasons: readonly TierReason[],
  findings: readonly FindingView[],
  policyDetail?: PolicyDetailView,
): TierDriver[] {
  const grouped = new Map<string, TierReason>();
  for (const reason of reasons) {
    const rec = reason as unknown as Record<string, unknown>;
    const source = String(reason.source ?? rec.driver_type ?? "RULE").toUpperCase();
    const code = String(reason.ref ?? rec.rule_id ?? rec.code ?? "");
    const key = `${source}:${code}`;
    const prev = grouped.get(key);
    if (!prev || reason.tier > prev.tier) {
      grouped.set(key, { ...reason, source: source as TierReason["source"], ref: code });
    }
  }

  const drivers: TierDriver[] = [];
  for (const [key, reason] of grouped) {
    const code = reason.ref;
    const floor = `Sets the minimum risk tier to ${reason.tier}.`;
    if (code === "NO_FINDINGS") {
      drivers.push({
        key,
        code,
        tier: reason.tier,
        badge: "No issues",
        badgeClass: SEVERITY_BADGE.LOW!,
        title: "No findings were raised",
        detail: "With nothing to flag, the case starts at the lowest risk tier.",
      });
      continue;
    }
    if (reason.source === "RULE") {
      const rule = policyDetail?.content.tier_rules?.find((r) => r.id === code);
      drivers.push({
        key,
        code,
        tier: reason.tier,
        badge: "Policy rule",
        badgeClass: "border-sky-200 bg-sky-50 text-sky-900",
        title: rule?.description || "A policy rule applies to this case",
        detail: floor,
      });
      continue;
    }
    const matching = findings.filter((f) => f.code === code);
    const first = matching[0];
    const isSystem = reason.source === "SYSTEM";
    const docTypes = matching
      .map((f) => f.values?.doc_type)
      .filter((v): v is string => Boolean(v))
      .map(formatDocTypeLabel);
    const what =
      docTypes.length > 1
        ? `Affects: ${docTypes.join(", ")}.`
        : matching.length > 1
          ? `Raised ${matching.length} times.`
          : (first?.description ?? "");
    drivers.push({
      key,
      code,
      tier: reason.tier,
      badge: isSystem ? "System" : first ? severityLabel(first.severity) : "Finding",
      badgeClass: isSystem
        ? "border-red-300 bg-red-50 text-red-900"
        : (SEVERITY_BADGE[first?.severity ?? ""] ?? SEVERITY_BADGE.MEDIUM!),
      title: first?.title ?? code.replace(/^FND_/, "").replace(/_/g, " ").toLowerCase(),
      detail: [what, floor].filter(Boolean).join(" "),
    });
  }
  return drivers.sort((a, b) => b.tier - a.tier);
}

export function TierCard({
  riskTier,
  tierReasons,
  analysisRun,
  policyDetail,
  keyMetrics,
  findings = [],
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
  const drivers = buildTierDrivers(reasons, findings, policyDetail);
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
              {slaHours !== undefined ? `Review within ${slaHours}h · ` : ""}
              {commentRequired
                ? "A written reason is required for this tier"
                : "Calculated from the findings and the policy's rules"}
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
        {drivers.length === 0 ? (
          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2.5 text-xs text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Nothing in this analysis raised the risk tier.</span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                Why this tier ({drivers.length})
              </p>
              {onSelectFindings ? (
                <button
                  type="button"
                  onClick={onSelectFindings}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  See all findings →
                </button>
              ) : null}
            </div>
            <ul className="space-y-2">
              {drivers.map((driver) => (
                <li
                  key={driver.key}
                  className="flex items-start gap-2.5 rounded-md border border-border-subtle bg-slate-50/60 px-3 py-2"
                >
                  <ShieldAlert
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                          driver.badgeClass,
                        )}
                      >
                        {driver.badge}
                      </span>
                      <span className="text-sm font-medium text-ink-primary">{driver.title}</span>
                      <span
                        className="font-mono text-[10px] text-ink-muted"
                        title="Reference code (audit trail)"
                      >
                        {driver.code}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary">{driver.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {hasPhase23 || extensionSlot ? (
          <div className="border-t border-border-subtle pt-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-secondary">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cross-document &amp; bureau checks</span>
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
