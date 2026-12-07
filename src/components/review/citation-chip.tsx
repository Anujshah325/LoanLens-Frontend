"use client";

import { FileSearch, FileText, ReceiptText } from "lucide-react";

import type { FindingCitation } from "@/lib/types";
import { cn } from "@/lib/utils";

const FIELD_LABELS: Record<string, string> = {
  manifest: "Document list",
  submission_files: "Uploaded files",
  submission_pages: "Page list",
  account_holder: "Account holder",
};

/** Readable name for a non-page citation (`manifest`, `workflow:compute_metrics`, ...). */
export function citationFieldLabel(field: string): string {
  if (field.startsWith("workflow:")) {
    return "Automated step";
  }
  return FIELD_LABELS[field] ?? field.replace(/_/g, " ");
}

export interface CitationChipProps {
  citation: FindingCitation;
  activePage?: number | null;
  onSelectPage?: (pageNumber: number, quote?: string | null) => void;
  onSelectManifest?: (field?: string | null) => void;
}

export function CitationChip({
  citation,
  activePage = null,
  onSelectPage,
  onSelectManifest,
}: CitationChipProps) {
  if (citation.page_number !== null && citation.page_number !== undefined) {
    const pageNum = citation.page_number;
    const isActive = activePage === pageNum;
    return (
      <button
        type="button"
        onClick={() => onSelectPage?.(pageNum, citation.quote ?? null)}
        title={
          citation.quote
            ? `Open page ${pageNum} (quote: "${citation.quote}")`
            : `Open page ${pageNum}`
        }
        className={cn(
          "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors",
          isActive
            ? "border-blue-700 bg-blue-700 text-white"
            : "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100",
        )}
      >
        <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Page {pageNum}</span>
        {citation.transaction_id ? " " : null}
        {citation.transaction_id ? (
          <span className="inline-flex items-center gap-0.5 opacity-85">
            <ReceiptText className="h-2.5 w-2.5" aria-hidden="true" />
            <span>transaction</span>
          </span>
        ) : null}
      </button>
    );
  }

  if (citation.field) {
    const fieldName = citation.field;
    return (
      <button
        type="button"
        onClick={() => onSelectManifest?.(fieldName)}
        title={`Open the document list (${fieldName})`}
        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-800 transition-colors hover:bg-slate-200"
      >
        <FileSearch className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{citationFieldLabel(fieldName)}</span>
      </button>
    );
  }

  return (
    <span className="inline-flex items-center rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-ink-muted">
      Evidence on file
    </span>
  );
}
