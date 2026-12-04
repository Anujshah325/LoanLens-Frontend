"use client";

import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  Printer,
  RefreshCw,
} from "lucide-react";
import { useState, type ComponentPropsWithoutRef } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { formatUtcTimestamp, shortChecksum } from "@/lib/format";
import { useCreditMemo } from "@/lib/queries";
import { ApplicationStatus, type ApplicationView } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface CreditMemoViewerProps {
  applicationId: string;
  application: ApplicationView;
  analysisRunId?: string | null;
  fallbackDraftMarkdown?: string;
}

const MARKDOWN_COMPONENTS: Components = {
  h1: (props: ComponentPropsWithoutRef<"h1">) => (
    <h1 className="border-b border-border-subtle pb-2 text-lg font-bold text-ink-primary" {...props} />
  ),
  h2: (props: ComponentPropsWithoutRef<"h2">) => (
    <h2 className="mt-5 mb-2 text-sm font-semibold uppercase tracking-wide text-ink-primary" {...props} />
  ),
  h3: (props: ComponentPropsWithoutRef<"h3">) => (
    <h3 className="mt-3 mb-1.5 text-xs font-semibold text-ink-primary" {...props} />
  ),
  p: (props: ComponentPropsWithoutRef<"p">) => (
    <p className="my-2 text-xs leading-relaxed text-ink-secondary" {...props} />
  ),
  ul: (props: ComponentPropsWithoutRef<"ul">) => (
    <ul className="my-2 list-disc space-y-1 pl-5 text-xs text-ink-secondary" {...props} />
  ),
  ol: (props: ComponentPropsWithoutRef<"ol">) => (
    <ol className="my-2 list-decimal space-y-1 pl-5 text-xs text-ink-secondary" {...props} />
  ),
  table: (props: ComponentPropsWithoutRef<"table">) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse border border-border-subtle text-left text-xs" {...props} />
    </div>
  ),
  th: (props: ComponentPropsWithoutRef<"th">) => (
    <th
      className="border border-border-subtle bg-slate-50 px-3 py-1.5 font-semibold text-ink-primary"
      {...props}
    />
  ),
  td: (props: ComponentPropsWithoutRef<"td">) => (
    <td
      className="border border-border-subtle px-3 py-1.5 font-mono tabular-nums text-ink-primary"
      {...props}
    />
  ),
  code: (props: ComponentPropsWithoutRef<"code">) => (
    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-ink-primary" {...props} />
  ),
  blockquote: (props: ComponentPropsWithoutRef<"blockquote">) => (
    <blockquote
      className="my-2 border-l-2 border-slate-300 pl-3 text-xs italic text-ink-secondary"
      {...props}
    />
  ),
};

export function CreditMemoViewer({
  applicationId,
  application,
  analysisRunId,
  fallbackDraftMarkdown,
}: CreditMemoViewerProps) {
  const memoQuery = useCreditMemo(applicationId, { runId: analysisRunId });
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  const memo = memoQuery.data;
  const markdownText = memo?.content_markdown || fallbackDraftMarkdown || "";
  const isFinal =
    Boolean(memo?.decision_id) ||
    application.status === ApplicationStatus.REFERRED_FOR_SANCTION ||
    application.status === ApplicationStatus.REJECTED;

  function handleCopyMarkdown() {
    if (!markdownText) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(markdownText);
    }
    setCopiedMarkdown(true);
    setTimeout(() => setCopiedMarkdown(false), 1800);
  }

  function handleCopyHash() {
    if (!memo?.content_hash) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(memo.content_hash);
    }
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1800);
  }

  if (memoQuery.isLoading && !fallbackDraftMarkdown) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6">
          <div className="h-6 w-48 animate-pulse rounded bg-slate-100" />
          <div className="h-64 animate-pulse rounded bg-slate-100" />
        </CardContent>
      </Card>
    );
  }

  if (memoQuery.isError && !fallbackDraftMarkdown) {
    return (
      <Card className="border-red-200 bg-red-50/40">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5 text-xs text-red-900">
          <span>
            {memoQuery.error instanceof ApiError
              ? formatApiErrorMessage(memoQuery.error)
              : "Unable to load Credit Memo for this analysis run."}
          </span>
          <Button variant="outline" size="sm" onClick={() => void memoQuery.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <FileText className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            <CardTitle>Credit Review Memo</CardTitle>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold",
                isFinal
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-amber-200 bg-amber-50 text-amber-800",
              )}
            >
              {isFinal ? `Final v${memo?.version ?? 2}` : `Draft v${memo?.version ?? 1}`}
            </span>
            {memo?.content_hash ? (
              <button
                type="button"
                onClick={handleCopyHash}
                title="Copy full SHA-256 content hash"
                className="inline-flex items-center gap-1 rounded border border-border-subtle bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-ink-secondary hover:text-ink-primary"
              >
                <span>sha256:{shortChecksum(memo.content_hash, 12)}</span>
                {copiedHash ? (
                  <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" aria-hidden="true" />
                )}
              </button>
            ) : null}
            {memo?.generated_at ? (
              <span className="text-[11px] text-ink-muted">
                Generated: {formatUtcTimestamp(memo.generated_at)}
              </span>
            ) : null}
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!markdownText}
              onClick={handleCopyMarkdown}
            >
              {copiedMarkdown ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Copied Markdown</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Markdown</span>
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!markdownText}
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print / Export PDF</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="bg-slate-50/40 p-5">
          {memo?.memo_status === "FAILED" ? (
            <div
              role="alert"
              className="mb-4 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Credit memo generation failed for this run; decision state remains safely recorded.
              </span>
            </div>
          ) : null}

          {!markdownText ? (
            <div className="rounded-md border border-border-subtle bg-surface p-6 text-center text-xs text-ink-secondary">
              Credit memo content is not available for this analysis run yet.
            </div>
          ) : (
            <article
              aria-label="Credit memo document"
              className="mx-auto max-w-[780px] rounded-lg border border-border-subtle bg-white p-6 shadow-sm print:max-w-none print:border-0 print:p-0 print:shadow-none"
            >
              {/* react-markdown strips/ignores raw HTML safely by default without rehype-raw (FR-14) */}
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
                {markdownText}
              </ReactMarkdown>
            </article>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
