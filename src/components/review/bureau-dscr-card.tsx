"use client";

import { AlertTriangle, CheckCircle2, Landmark, ShieldAlert } from "lucide-react";

import { FindingCard } from "@/components/review/finding-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/format";
import {
  compareDecimalMetricStrings,
  readResolvedMetric,
  sortFindingsBySeverity,
} from "@/lib/review-utils";
import type { FindingView, MetricView, PolicyDetailView } from "@/lib/types";

export interface BureauDscrCardProps {
  keyMetrics: Record<string, string | number | null>;
  metrics: MetricView[];
  findings: FindingView[];
  policyDetail?: PolicyDetailView;
  activePage?: number | null;
  onSelectPage: (pageNumber: number, quote?: string | null) => void;
  onSelectManifest: () => void;
}

const BUREAU_DSCR_CODES = new Set([
  "FND_POL_DSCR_BELOW_MIN",
  "FND_POL_BUREAU_DPD",
  "FND_POL_BUREAU_ENQUIRIES",
  "FND_XDOC_BUREAU_LOAN_NOT_DECLARED",
]);

function readPolicyLimitString(
  limits: Record<string, string | number> | undefined,
  key: string,
): string | null {
  if (!limits || limits[key] === undefined || limits[key] === null) {
    return null;
  }
  return String(limits[key]);
}

export function BureauDscrCard({
  keyMetrics,
  metrics,
  findings,
  policyDetail,
  activePage = null,
  onSelectPage,
  onSelectManifest,
}: BureauDscrCardProps) {
  const dscr = readResolvedMetric(keyMetrics, metrics, "dscr");
  const leverageRatio = readResolvedMetric(keyMetrics, metrics, "leverage_ratio");
  const currentRatio = readResolvedMetric(keyMetrics, metrics, "current_ratio");
  const maxDpd12m = readResolvedMetric(keyMetrics, metrics, "bureau_max_dpd_12m");
  const activeAccounts = readResolvedMetric(keyMetrics, metrics, "bureau_active_accounts");
  const enquiries6m = readResolvedMetric(keyMetrics, metrics, "bureau_enquiries_6m");
  const bureauEmiTotal = readResolvedMetric(keyMetrics, metrics, "bureau_emi_total");

  const dscrMin = readPolicyLimitString(policyDetail?.content.limits, "dscr_min");
  const dpdHigh = readPolicyLimitString(policyDetail?.content.limits, "dpd_high");
  const dpdCritical = readPolicyLimitString(policyDetail?.content.limits, "dpd_critical");
  const enquiriesMax = readPolicyLimitString(policyDetail?.content.limits, "enquiries_6m_max");

  const dscrOk = dscr && dscrMin ? compareDecimalMetricStrings(dscr, dscrMin) >= 0 : null;
  const dpdCriticalBreach =
    maxDpd12m && dpdCritical ? compareDecimalMetricStrings(maxDpd12m, dpdCritical) >= 0 : false;
  const dpdHighBreach =
    maxDpd12m && dpdHigh ? compareDecimalMetricStrings(maxDpd12m, dpdHigh) >= 0 : false;
  const enquiriesBreach =
    enquiries6m && enquiriesMax ? compareDecimalMetricStrings(enquiries6m, enquiriesMax) > 0 : false;

  const bureauFindings = sortFindingsBySeverity(
    findings.filter((f) => BUREAU_DSCR_CODES.has(f.code)),
  );

  const hasAnySignal =
    dscr !== null ||
    leverageRatio !== null ||
    currentRatio !== null ||
    maxDpd12m !== null ||
    activeAccounts !== null ||
    enquiries6m !== null ||
    bureauEmiTotal !== null ||
    bureauFindings.length > 0;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>Bureau Conduct &amp; Debt Service Coverage (DSCR)</span>
          </CardTitle>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Phase 3 audited financial solvency ratios and credit bureau delinquency/obligation checks.
          </p>
        </div>
        {dscrMin ? (
          <span className="rounded border border-border-subtle bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
            Min DSCR: {dscrMin}x
          </span>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {!hasAnySignal ? (
          <div className="rounded-md border border-dashed border-border-subtle bg-canvas px-4 py-6 text-center text-xs text-ink-secondary">
            <p className="font-medium text-ink-primary">
              No Bureau Report or Audited Financials metrics recorded for this analysis run.
            </p>
            <p className="mt-1 text-ink-muted">
              DSCR, leverage/current ratios, 12-month Max DPD, and bureau obligations populate here
              once Phase 3 documents are analyzed.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-ink-secondary">DSCR</p>
                  {dscrOk === true ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                      <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                      Above Min
                    </span>
                  ) : dscrOk === false ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-800">
                      <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                      Below Min
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink-primary">
                  {dscr !== null ? `${dscr}x` : "—"}
                </p>
                {leverageRatio !== null || currentRatio !== null ? (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                    {leverageRatio !== null ? `Lev: ${leverageRatio}x` : ""}
                    {leverageRatio !== null && currentRatio !== null ? " · " : ""}
                    {currentRatio !== null ? `Curr: ${currentRatio}x` : ""}
                  </p>
                ) : null}
              </div>

              <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-ink-secondary">Max DPD (12m)</p>
                  {dpdCriticalBreach ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-800">
                      <ShieldAlert className="h-2.5 w-2.5" aria-hidden="true" />
                      Critical DPD
                    </span>
                  ) : dpdHighBreach ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                      <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                      Elevated DPD
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink-primary">
                  {maxDpd12m !== null ? `${maxDpd12m} days` : "—"}
                </p>
              </div>

              <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-ink-secondary">Bureau Monthly EMI</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink-primary">
                  {formatINR(bureauEmiTotal)}
                </p>
                {activeAccounts !== null ? (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                    Active accounts: {activeAccounts}
                  </p>
                ) : null}
              </div>

              <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-ink-secondary">
                    Credit Enquiries (6m)
                  </p>
                  {enquiriesBreach ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                      <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                      High Volume
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink-primary">
                  {enquiries6m ?? "—"}
                </p>
                {enquiriesMax ? (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                    Policy Max: {enquiriesMax}
                  </p>
                ) : null}
              </div>
            </div>

            {bureauFindings.length > 0 ? (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                  Bureau &amp; DSCR Policy Findings ({bureauFindings.length})
                </h3>
                <div className="space-y-2">
                  {bureauFindings.map((finding) => (
                    <FindingCard
                      key={finding.id}
                      finding={finding}
                      activePage={activePage}
                      onSelectPage={onSelectPage}
                      onSelectManifest={onSelectManifest}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
