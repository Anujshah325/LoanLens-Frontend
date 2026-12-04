"use client";

import { Bot, Quote, ShieldAlert } from "lucide-react";

import { CitationChip } from "@/components/review/citation-chip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SeverityBadge } from "@/components/ui/status-pills";
import { formatRatioPercent } from "@/lib/format";
import { sortFindingsBySeverity } from "@/lib/review-utils";
import { FindingSource, type AnalysisRunInfo, type FindingView } from "@/lib/types";

export interface AiReviewPanelProps {
  findings: FindingView[];
  analysisRun?: AnalysisRunInfo | null;
  activePage?: number | null;
  onSelectPage: (pageNumber: number, quote?: string | null) => void;
  onSelectManifest: () => void;
}

export function AiReviewPanel({
  findings,
  analysisRun,
  activePage = null,
  onSelectPage,
  onSelectManifest,
}: AiReviewPanelProps) {
  const aiFindings = sortFindingsBySeverity(
    findings.filter((finding) => finding.source === FindingSource.AI),
  );
  const aiSystemAlert = findings.find(
    (finding) => finding.code.startsWith("FND_SYS_AI") || finding.code === "FND_SYS_LLM_DEGRADED",
  );

  const modelLabel = [analysisRun?.llm_provider, analysisRun?.llm_model]
    .filter(Boolean)
    .join(" / ");

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-sky-700" aria-hidden="true" />
            <span>AI Qualitative Review &amp; Verbatim Quotes</span>
          </CardTitle>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Qualitative risk indicators extracted by LLM review with linked verbatim source page
            excerpts.
          </p>
        </div>
        {modelLabel ? (
          <span className="rounded border border-border-subtle bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
            {modelLabel}
          </span>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {aiSystemAlert ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              <strong className="font-semibold">{aiSystemAlert.code}:</strong>{" "}
              {aiSystemAlert.description}
            </span>
          </div>
        ) : null}

        {aiFindings.length === 0 ? (
          <div className="rounded-md border border-dashed border-border-subtle bg-canvas px-4 py-6 text-center text-xs text-ink-secondary">
            <p className="font-medium text-ink-primary">
              No qualitative AI findings recorded in this analysis run.
            </p>
            <p className="mt-1 text-ink-muted">
              Qualitative AI risk observations and verbatim document quotes appear here when raised.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {aiFindings.map((finding) => {
              const quotedCitations = finding.citations.filter((c) => Boolean(c.quote?.trim()));

              return (
                <div
                  key={finding.id}
                  className="rounded-lg border border-border-subtle bg-surface p-4 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={finding.severity} />
                      <span className="font-mono text-xs font-medium text-ink-secondary">
                        {finding.code}
                      </span>
                    </div>
                    {finding.confidence ? (
                      <span className="font-mono text-[11px] text-ink-muted">
                        Confidence: {formatRatioPercent(finding.confidence, 0)}
                      </span>
                    ) : null}
                  </div>

                  <h3 className="mt-2 text-sm font-semibold text-ink-primary">{finding.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    {finding.description}
                  </p>

                  {quotedCitations.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {quotedCitations.map((citation, idx) => (
                        <div
                          key={`${finding.id}-quote-${idx}`}
                          className="rounded-md border border-sky-200 bg-sky-50/50 px-3 py-2"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <blockquote className="flex min-w-0 flex-1 items-start gap-2 text-xs text-ink-primary">
                              <Quote
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700"
                                aria-hidden="true"
                              />
                              <span className="font-mono leading-relaxed break-words">
                                &ldquo;{citation.quote}&rdquo;
                              </span>
                            </blockquote>
                            <CitationChip
                              citation={citation}
                              activePage={activePage}
                              onSelectPage={onSelectPage}
                              onSelectManifest={onSelectManifest}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : finding.citations.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {finding.citations.map((citation, idx) => (
                        <CitationChip
                          key={`${finding.id}-cit-${idx}`}
                          citation={citation}
                          activePage={activePage}
                          onSelectPage={onSelectPage}
                          onSelectManifest={onSelectManifest}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
