"use client";

import { AlertTriangle, CheckCircle2, FileSpreadsheet, GitCompareArrows } from "lucide-react";

import { FindingCard } from "@/components/review/finding-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR, formatRatioPercent } from "@/lib/format";
import {
  buildGstVsBankSeries,
  compareDecimalMetricStrings,
  readResolvedMetric,
  sortFindingsBySeverity,
} from "@/lib/review-utils";
import type { FindingView, MetricView, PolicyDetailView } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface CrossDocPanelProps {
  keyMetrics: Record<string, string | number | null>;
  metrics: MetricView[];
  findings: FindingView[];
  policyDetail?: PolicyDetailView;
  activePage?: number | null;
  onSelectPage: (pageNumber: number, quote?: string | null) => void;
  onSelectManifest: () => void;
}

const CROSS_DOC_ONLY_PREFIX = "FND_XDOC_";
const CROSS_DOC_BUREAU_CODE = "FND_XDOC_BUREAU_LOAN_NOT_DECLARED";

function evaluateBandStatus(
  value: string | null,
  minBound: string | undefined,
  maxBound: string | undefined,
): "within" | "out" | "unknown" {
  if (!value || !minBound || !maxBound) {
    return "unknown";
  }
  const geMin = compareDecimalMetricStrings(value, minBound) >= 0;
  const leMax = compareDecimalMetricStrings(value, maxBound) <= 0;
  return geMin && leMax ? "within" : "out";
}

export function CrossDocPanel({
  keyMetrics,
  metrics,
  findings,
  policyDetail,
  activePage = null,
  onSelectPage,
  onSelectManifest,
}: CrossDocPanelProps) {
  const gstWindowTotal = readResolvedMetric(keyMetrics, metrics, "gst_turnover_window_total");
  const gstToBankRatio = readResolvedMetric(keyMetrics, metrics, "gst_to_bank_ratio");
  const gstGapCount = readResolvedMetric(keyMetrics, metrics, "gst_filing_gap_count");
  const gstLateCount = readResolvedMetric(keyMetrics, metrics, "gst_late_filing_count");

  const itrTurnover = readResolvedMetric(keyMetrics, metrics, "itr_latest_turnover");
  const itrTotalIncome = readResolvedMetric(keyMetrics, metrics, "itr_latest_total_income");
  const itrToGstRatio = readResolvedMetric(keyMetrics, metrics, "itr_to_gst_annual_ratio");
  const declaredVsGstRatio = readResolvedMetric(
    keyMetrics,
    metrics,
    "declared_vs_gst_annual_ratio",
  );
  const financialsToGstRatio = readResolvedMetric(
    keyMetrics,
    metrics,
    "financials_to_gst_revenue_ratio",
  );

  const monthlyComparison = buildGstVsBankSeries(metrics);
  const crossDocFindings = sortFindingsBySeverity(
    findings.filter(
      (f) => f.code.startsWith(CROSS_DOC_ONLY_PREFIX) && f.code !== CROSS_DOC_BUREAU_CODE,
    ),
  );

  const hasAnyCrossDocMetric =
    gstWindowTotal !== null ||
    gstToBankRatio !== null ||
    gstGapCount !== null ||
    gstLateCount !== null ||
    itrTurnover !== null ||
    itrTotalIncome !== null ||
    itrToGstRatio !== null ||
    declaredVsGstRatio !== null ||
    financialsToGstRatio !== null ||
    monthlyComparison.length > 0;

  const gstMin = policyDetail?.content.tolerances.gst_bank_ratio_min;
  const gstMax = policyDetail?.content.tolerances.gst_bank_ratio_max;
  const gstBandStatus = evaluateBandStatus(gstToBankRatio, gstMin, gstMax);
  const itrTolerancePct = policyDetail?.content.tolerances.itr_gst_pct;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>Cross-Document Reconciliation (GST · ITR · Financials)</span>
          </CardTitle>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Aligned GSTR-3B turnover vs. verified bank operating inflows and annual statutory
            filings.
          </p>
        </div>
        {gstMin && gstMax ? (
          <span className="rounded border border-border-subtle bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
            Policy Band: {formatRatioPercent(gstMin, 0)}–{formatRatioPercent(gstMax, 0)}
          </span>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {!hasAnyCrossDocMetric && crossDocFindings.length === 0 ? (
          <div className="rounded-md border border-dashed border-border-subtle bg-canvas px-4 py-6 text-center text-xs text-ink-secondary">
            <p className="font-medium text-ink-primary">
              No GST, ITR, or Financials cross-document metrics recorded for this analysis run.
            </p>
            <p className="mt-1 text-ink-muted">
              Monthly GST vs. Bank alignment and ITR vs. GST checks populate automatically when
              Phase 2–3 returns and statements are analyzed.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-ink-secondary">
                  GST Turnover (Aligned Window)
                </p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink-primary">
                  {formatINR(gstWindowTotal)}
                </p>
              </div>

              <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-ink-secondary">GST / Bank Ratio</p>
                  {gstBandStatus === "within" ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                      <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                      In Band
                    </span>
                  ) : gstBandStatus === "out" ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                      <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                      Variance
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink-primary">
                  {gstToBankRatio !== null ? formatRatioPercent(gstToBankRatio, 1) : "—"}
                </p>
              </div>

              <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-ink-secondary">
                  ITR Turnover vs. GST
                  {itrTolerancePct ? ` (±${formatRatioPercent(itrTolerancePct, 0)})` : ""}
                </p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink-primary">
                  {itrToGstRatio !== null ? formatRatioPercent(itrToGstRatio, 1) : "—"}
                </p>
                {itrTurnover !== null ? (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                    ITR: {formatINR(itrTurnover)}
                  </p>
                ) : null}
              </div>

              <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-ink-secondary">GST Filing Hygiene</p>
                <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono text-xs text-ink-primary">
                  <span>
                    Gaps: <strong>{gstGapCount ?? "—"}</strong>
                  </span>
                  <span className="text-ink-muted">·</span>
                  <span>
                    Late: <strong>{gstLateCount ?? "—"}</strong>
                  </span>
                </div>
                {declaredVsGstRatio !== null || financialsToGstRatio !== null || itrTotalIncome !== null ? (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                    {financialsToGstRatio !== null
                      ? `Fin/GST: ${formatRatioPercent(financialsToGstRatio, 1)}`
                      : declaredVsGstRatio !== null
                        ? `Decl/GST: ${formatRatioPercent(declaredVsGstRatio, 1)}`
                        : `ITR Inc: ${formatINR(itrTotalIncome)}`}
                  </p>
                ) : null}
              </div>
            </div>

            {monthlyComparison.length > 0 ? (
              <div className="overflow-x-auto rounded-md border border-border-subtle">
                <div className="flex items-center gap-2 border-b border-border-subtle bg-slate-50/80 px-4 py-2 text-xs font-medium text-ink-secondary">
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>GST Monthly vs. Bank Operating Credits ({monthlyComparison.length} periods)</span>
                </div>
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-subtle bg-slate-50/40 text-ink-secondary">
                      <th scope="col" className="px-4 py-2 font-medium">
                        Period
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">
                        GST Turnover
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">
                        Bank Operating Credits
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">
                        Variance (GST − Bank)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle font-mono tabular-nums">
                    {monthlyComparison.map((row) => (
                      <tr key={row.period} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2 font-medium text-ink-primary">{row.period}</td>
                        <td className="px-4 py-2 text-right text-ink-primary">
                          {formatINR(row.gstTurnoverRaw)}
                        </td>
                        <td className="px-4 py-2 text-right text-ink-primary">
                          {formatINR(row.bankOperatingRaw)}
                        </td>
                        <td
                          className={cn(
                            "px-4 py-2 text-right",
                            row.direction === "above"
                              ? "text-sky-800"
                              : row.direction === "below"
                                ? "text-amber-800"
                                : "text-ink-secondary",
                          )}
                        >
                          {row.deltaInr !== null ? (
                            <>
                              {formatINR(row.deltaInr)}
                              {row.deltaPct ? ` (${row.deltaPct}%)` : ""}
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {crossDocFindings.length > 0 ? (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                  Cross-Document Variance Findings ({crossDocFindings.length})
                </h3>
                <div className="space-y-2">
                  {crossDocFindings.map((finding) => (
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
