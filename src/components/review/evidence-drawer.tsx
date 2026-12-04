"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileWarning,
  X,
} from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { TextMethodBadge } from "@/components/ui/status-pills";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { formatRatioPercent } from "@/lib/format";
import { formatDocTypeLabel } from "@/lib/policy-utils";
import { buildPageEvidenceQueryOptions, usePageEvidence } from "@/lib/queries";
import { splitHighlightedQuote } from "@/lib/review-utils";
import { TextMethod } from "@/lib/types";

export interface EvidenceDrawerProps {
  applicationId: string;
  pageNumber: number | null;
  analysisRunId?: string | null;
  highlightQuote?: string | null;
  totalPages?: number | null;
  onStepPage: (nextPage: number) => void;
  onClearPage: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function EvidenceDrawer({
  applicationId,
  pageNumber,
  analysisRunId,
  highlightQuote,
  totalPages = null,
  onStepPage,
  onClearPage,
}: EvidenceDrawerProps) {
  const queryClient = useQueryClient();
  const pageQuery = usePageEvidence(applicationId, pageNumber, {
    runId: analysisRunId,
  });

  const canGoPrev = pageNumber !== null && pageNumber > 1;
  const canGoNext =
    pageNumber !== null &&
    (totalPages === null || totalPages === undefined || pageNumber < totalPages);

  useEffect(() => {
    if (
      pageNumber === null ||
      !pageQuery.data ||
      (totalPages !== null && totalPages !== undefined && pageNumber >= totalPages)
    ) {
      return;
    }
    void queryClient.prefetchQuery(
      buildPageEvidenceQueryOptions(applicationId, pageNumber + 1, analysisRunId),
    );
  }, [applicationId, analysisRunId, pageNumber, pageQuery.data, queryClient, totalPages]);

  useEffect(() => {
    if (pageNumber === null) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (isEditableTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.key === "[" && canGoPrev && pageNumber !== null) {
        event.preventDefault();
        onStepPage(pageNumber - 1);
      } else if (event.key === "]" && canGoNext && pageNumber !== null) {
        event.preventDefault();
        onStepPage(pageNumber + 1);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canGoNext, canGoPrev, onStepPage, pageNumber]);

  if (pageNumber === null) {
    return (
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
          Evidence Page Inspector
        </p>
        <div className="rounded-md border border-border-subtle bg-slate-50 p-4 text-xs text-ink-secondary">
          Click any <span className="font-mono">[p.X]</span> citation chip in Findings or{" "}
          <span className="font-mono">[p.X–p.Y]</span> in Manifest to inspect verbatim page text,
          document classification, and <span className="font-mono">LLM_VISION</span> provenance.
        </div>
      </div>
    );
  }

  const data = pageQuery.data;
  const isVision =
    data?.text_method === TextMethod.LLM_VISION || data?.text_method === TextMethod.MIXED;

  return (
    <div className="space-y-3">
      {/* Header & Stepping Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-sm font-semibold text-ink-primary">
            Page {pageNumber}
          </span>
          {totalPages ? (
            <span className="font-mono text-xs text-ink-muted">/ {totalPages}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            aria-label="Previous page"
            title="Previous page ([)"
            disabled={!canGoPrev}
            onClick={() => canGoPrev && onStepPage(pageNumber - 1)}
            className="h-7 px-2"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="font-mono text-[10px]">[</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label="Next page"
            title="Next page (])"
            disabled={!canGoNext}
            onClick={() => canGoNext && onStepPage(pageNumber + 1)}
            className="h-7 px-2"
          >
            <span className="font-mono text-[10px]">]</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Clear selected page"
            onClick={onClearPage}
            className="h-7 px-2"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {pageQuery.isLoading ? (
        <div className="space-y-2">
          <div className="h-12 animate-pulse rounded bg-slate-100" />
          <div className="h-64 animate-pulse rounded bg-slate-100" />
        </div>
      ) : pageQuery.isError ? (
        <div
          role="alert"
          className="space-y-2.5 rounded-md border border-red-200 bg-red-50/70 p-3 text-xs text-red-950"
        >
          <div className="flex items-start gap-2">
            <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                {pageQuery.error instanceof ApiError &&
                (pageQuery.error.status === 404 || pageQuery.error.code === "ERR_NOT_FOUND")
                  ? "Page not found in this submission"
                  : "Unable to load page evidence"}
              </p>
              <p className="text-red-900">
                {pageQuery.error instanceof ApiError
                  ? formatApiErrorMessage(pageQuery.error)
                  : "An unexpected error occurred while loading the page."}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={onClearPage}>
            Close Page Inspector
          </Button>
        </div>
      ) : data ? (
        <div className="space-y-3">
          {/* File & Classification Meta */}
          <div className="space-y-2 rounded-md border border-border-subtle bg-slate-50/70 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="truncate font-medium text-ink-primary">
                {data.source_filename ?? data.file_id}
              </span>
              <span className="font-mono text-[11px] text-ink-secondary">
                p. {data.page_in_file} in file
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-ink-primary">
                {formatDocTypeLabel(data.detected_type)} ({data.detected_type}) ·{" "}
                {formatRatioPercent(data.confidence, 0)}
              </span>
              <TextMethodBadge method={data.text_method} />
              <span className="font-mono text-[10px] text-ink-muted">cls: {data.method}</span>
            </div>
          </div>

          {/* Vision Provenance Banner (D-032) */}
          {isVision ? (
            <div
              role="note"
              className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <Eye className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold">LLM Vision Transcription</p>
                <p className="text-amber-900">
                  Text transcribed verbatim from image/scan. Verify extracted amounts against
                  running balance checks.
                </p>
                {data.vision_confidence ? (
                  <p className="font-mono text-[11px] text-amber-900">
                    Vision confidence: {formatRatioPercent(data.vision_confidence, 0)}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Highlight Indicator */}
          {highlightQuote ? (
            <div className="flex items-center gap-1.5 rounded border border-amber-200 bg-amber-50/60 px-2.5 py-1.5 text-[11px] text-amber-950">
              <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" aria-hidden="true" />
              <span className="truncate">
                Highlighting excerpt: <span className="font-mono">&ldquo;{highlightQuote}&rdquo;</span>
              </span>
            </div>
          ) : null}

          {/* Escaped Plain Text Page Layer (FR-14) */}
          <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap break-words rounded-md border border-border-subtle bg-[#F1F5F9] p-3 font-mono text-xs leading-relaxed text-ink-primary">
            {splitHighlightedQuote(data.page_text, highlightQuote).map((seg, idx) =>
              seg.highlighted ? (
                <mark
                  key={`seg-${idx}`}
                  className="rounded bg-amber-200/80 px-0.5 text-ink-primary"
                >
                  {seg.text}
                </mark>
              ) : (
                <span key={`seg-${idx}`}>{seg.text}</span>
              ),
            )}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
