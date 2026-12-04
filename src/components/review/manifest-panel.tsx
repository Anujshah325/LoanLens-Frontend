"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CopyX,
  Eye,
  FileWarning,
  Filter,
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TextMethodBadge } from "@/components/ui/status-pills";
import { formatRatioPercent, shortChecksum } from "@/lib/format";
import { formatDocTypeLabel } from "@/lib/policy-utils";
import { getManifestEntries } from "@/lib/review-utils";
import {
  ExtractionStatus,
  TextMethod,
  type ManifestEntry,
  type ManifestView,
  type PolicyDetailView,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ManifestPanelProps {
  manifest?: ManifestView;
  policyDetail?: PolicyDetailView;
  visionOnly?: boolean;
  onToggleVisionOnly?: (next: boolean) => void;
  onSelectPage?: (pageNumber: number) => void;
  isLoading?: boolean;
}

const EXTRACTION_CLASSES: Record<ExtractionStatus, string> = {
  [ExtractionStatus.PENDING]: "border-slate-200 bg-slate-50 text-slate-600",
  [ExtractionStatus.EXTRACTED]: "border-emerald-200 bg-emerald-50 text-emerald-800",
  [ExtractionStatus.PARTIAL]: "border-amber-200 bg-amber-50 text-amber-800",
  [ExtractionStatus.FAILED]: "border-red-200 bg-red-50 text-red-800",
  [ExtractionStatus.SKIPPED]: "border-slate-200 bg-slate-100 text-slate-700",
};

function renderPageRangeLabel(start: number, end: number): string {
  return start === end ? `p.${start}` : `p.${start}–p.${end}`;
}

function getVerificationStatus(entry: ManifestEntry): {
  kind: "matched" | "whole_file" | "extra" | "unverified";
  label: string;
  detail?: string;
} {
  const rec = entry as unknown as Record<string, unknown>;
  const mismatch = rec.mismatch ? String(rec.mismatch).toUpperCase() : null;
  const mismatchType = rec.mismatch_type ? String(rec.mismatch_type).toUpperCase() : null;
  const declaredType =
    typeof rec.declared_doc_type === "string" ? rec.declared_doc_type : null;
  const verified = rec.type_verified;

  if (
    mismatch === "WHOLE_FILE" ||
    mismatchType === "WHOLE_FILE" ||
    verified === false ||
    (declaredType && declaredType !== entry.doc_type)
  ) {
    if (mismatch === "EXTRA_DOCUMENT" || mismatchType === "EXTRA_DOCUMENT") {
      return {
        kind: "extra",
        label: "Extra Document Detected",
        detail: declaredType ? `Declared: ${declaredType}` : undefined,
      };
    }
    return {
      kind: "whole_file",
      label: "WHOLE_FILE Mismatch",
      detail: declaredType ? `Declared: ${declaredType}` : undefined,
    };
  }
  if (mismatch === "EXTRA_DOCUMENT" || mismatchType === "EXTRA_DOCUMENT") {
    return {
      kind: "extra",
      label: "Extra Document Detected",
    };
  }
  if (verified === true || mismatch === null) {
    return { kind: "matched", label: "Matched" };
  }
  return { kind: "unverified", label: "Unverified" };
}

export function ManifestPanel({
  manifest,
  policyDetail,
  visionOnly = false,
  onToggleVisionOnly,
  onSelectPage,
  isLoading = false,
}: ManifestPanelProps) {
  const [duplicatesOpen, setDuplicatesOpen] = useState(true);
  const [unclassifiedOpen, setUnclassifiedOpen] = useState(true);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-5">
          <div className="h-48 animate-pulse rounded bg-slate-100" />
        </CardContent>
      </Card>
    );
  }

  const entries = getManifestEntries(manifest);
  const filteredEntries = visionOnly
    ? entries.filter(
        (doc) => doc.text_method === TextMethod.LLM_VISION || doc.text_method === TextMethod.MIXED,
      )
    : entries;

  const missingRequired = manifest?.missing_required_documents ?? [];
  const duplicateFiles = manifest?.duplicate_files ?? [];
  const manifestRec = manifest as unknown as Record<string, unknown> | undefined;
  const rawUnknown = manifest?.unknown_page_numbers ?? manifestRec?.unclassified_pages;
  const unclassifiedPages: number[] = Array.isArray(rawUnknown)
    ? rawUnknown.filter((n): n is number => typeof n === "number")
    : [];
  const imageOnlyPages: number[] = Array.isArray(manifest?.image_only_page_numbers)
    ? manifest.image_only_page_numbers.filter((n): n is number => typeof n === "number")
    : [];

  return (
    <div className="space-y-4">
      {missingRequired.length > 0 ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50/70 p-4 text-red-950"
        >
          <div className="flex items-start gap-2.5">
            <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="text-sm font-semibold">
                Missing Mandatory Policy Documents ({missingRequired.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {missingRequired.map((item, idx) => {
                  let docType = "DOCUMENT";
                  let sev: string | null = null;
                  if (typeof item === "string") {
                    docType = item;
                  } else {
                    const rec = item as unknown as Record<string, unknown>;
                    docType = String(rec.doc_type ?? rec.type ?? "DOCUMENT");
                    if (rec.severity || rec.severity_if_missing) {
                      sev = String(rec.severity ?? rec.severity_if_missing);
                    }
                  }
                  if (!sev && policyDetail?.content.required_documents) {
                    const found = policyDetail.content.required_documents.find(
                      (req) => req.type === docType,
                    );
                    if (found) {
                      sev = found.severity_if_missing;
                    }
                  }
                  return (
                    <span
                      key={`${docType}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-900"
                    >
                      <span>
                        Missing Mandatory: {formatDocTypeLabel(docType)} ({docType})
                      </span>
                      <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                        {sev ?? "REQUIRED"}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {duplicateFiles.length > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-4 py-3 text-amber-950">
          <button
            type="button"
            onClick={() => setDuplicatesOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold"
          >
            <span className="inline-flex items-center gap-2">
              <CopyX className="h-4 w-4 text-amber-700" aria-hidden="true" />
              <span>Duplicate Files Detected &amp; Excluded ({duplicateFiles.length})</span>
            </span>
            {duplicatesOpen ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {duplicatesOpen ? (
            <ul className="mt-2 space-y-1 border-t border-amber-200/70 pt-2 text-xs text-amber-900">
              {duplicateFiles.map((dup, idx) => {
                const rec = dup as unknown as Record<string, unknown>;
                const name = String(
                  rec.original_filename ?? rec.source_filename ?? rec.filename ?? rec.file_id ?? "Duplicate",
                );
                const hash = rec.sha256 ? shortChecksum(String(rec.sha256)) : null;
                const reason = rec.reason ? String(rec.reason) : "Excluded from financial totals";
                return (
                  <li key={`${name}-${idx}`} className="flex flex-wrap items-center gap-2 font-mono">
                    <span className="font-sans font-medium">{name}</span>
                    {hash ? <span className="text-[11px] opacity-80">sha256:{hash}</span> : null}
                    <span className="font-sans text-amber-800">— {reason}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      {unclassifiedPages.length > 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-ink-primary">
          <button
            type="button"
            onClick={() => setUnclassifiedOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>Unclassified (UNKNOWN) Pages ({unclassifiedPages.length})</span>
            </span>
            {unclassifiedOpen ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {unclassifiedOpen ? (
            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border-subtle pt-2">
              {unclassifiedPages.map((pageNo) => (
                <button
                  key={pageNo}
                  type="button"
                  onClick={() => onSelectPage?.(pageNo)}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs text-blue-700 hover:bg-blue-50"
                >
                  p.{pageNo}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {imageOnlyPages.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/40 px-4 py-2.5 text-xs text-amber-950">
          <div className="flex flex-wrap items-center gap-1.5">
            <Eye className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            <span className="font-medium">Image-Only Pages (OCR / Vision):</span>
            {imageOnlyPages.map((pageNo) => (
              <button
                key={`img-${pageNo}`}
                type="button"
                onClick={() => onSelectPage?.(pageNo)}
                className="rounded border border-amber-300 bg-white px-1.5 py-0.5 font-mono text-[11px] text-amber-900 hover:bg-amber-100"
              >
                p.{pageNo}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Document Manifest ({entries.length})</CardTitle>
            <p className="text-xs text-ink-secondary">
              Detected document segments, extraction quality, and declared type verification.
            </p>
          </div>
          {onToggleVisionOnly ? (
            <Button
              variant={visionOnly ? "primary" : "outline"}
              size="sm"
              onClick={() => onToggleVisionOnly(!visionOnly)}
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              {visionOnly ? "Showing Vision Pages Only" : "Filter Vision / Mixed"}
            </Button>
          ) : null}
        </CardHeader>

        <CardContent className="p-0">
          {filteredEntries.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-ink-secondary">
              {visionOnly
                ? "No LLM_VISION or MIXED segments in this submission."
                : "No document manifest segments recorded for this run."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                    <th className="px-4 py-2.5">Document Type</th>
                    <th className="px-4 py-2.5">Source File</th>
                    <th className="px-4 py-2.5">Pages</th>
                    <th className="px-4 py-2.5">Text Method</th>
                    <th className="px-4 py-2.5">Extraction</th>
                    <th className="px-4 py-2.5">Type Verification</th>
                    <th className="px-4 py-2.5 text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredEntries.map((entry, idx) => {
                    const verify = getVerificationStatus(entry);
                    const rec = entry as unknown as Record<string, unknown>;
                    const confidence =
                      typeof rec.confidence === "string"
                        ? formatRatioPercent(rec.confidence, 0)
                        : typeof rec.confidence === "number"
                          ? `${Math.round(rec.confidence * 100)}%`
                          : "—";

                    return (
                      <tr
                        key={`${entry.file_id ?? entry.doc_type}-${entry.page_start}-${idx}`}
                        className="hover:bg-slate-50/60"
                      >
                        <td className="px-4 py-3 font-medium text-ink-primary">
                          <div>{formatDocTypeLabel(entry.doc_type)}</div>
                          <div className="font-mono text-[10px] text-ink-muted">
                            {entry.doc_type}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">
                          <div className="max-w-[180px] truncate font-medium text-ink-primary">
                            {entry.source_filename ?? entry.file_id ?? "submission-file"}
                          </div>
                          {entry.extraction_status === ExtractionStatus.SKIPPED ? (
                            <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                              Skipped (Duplicate Statement — excluded from totals)
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => onSelectPage?.(entry.page_start)}
                            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50/70 px-2 py-0.5 font-mono text-xs font-medium text-blue-800 hover:bg-blue-100"
                            title={`Inspect ${renderPageRangeLabel(entry.page_start, entry.page_end)}`}
                          >
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            <span>[{renderPageRangeLabel(entry.page_start, entry.page_end)}]</span>
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          {entry.text_method ? (
                            <TextMethodBadge method={entry.text_method} />
                          ) : (
                            <span className="font-mono text-ink-muted">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {entry.extraction_status ? (
                            <span
                              className={cn(
                                "inline-flex rounded border px-2 py-0.5 font-mono text-[11px] font-medium",
                                EXTRACTION_CLASSES[entry.extraction_status],
                              )}
                            >
                              {entry.extraction_status}
                            </span>
                          ) : (
                            <span className="font-mono text-ink-muted">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {verify.kind === "matched" ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {verify.label}
                            </span>
                          ) : verify.kind === "whole_file" ? (
                            <div>
                              <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-800">
                                {verify.label}
                              </span>
                              {verify.detail ? (
                                <div className="mt-0.5 text-[11px] text-ink-secondary">
                                  {verify.detail}
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                              {verify.label}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-primary">
                          {confidence}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
