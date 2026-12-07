"use client";

import { Bot, ChevronDown, ChevronUp, Code2, ShieldAlert } from "lucide-react";
import { useState } from "react";

import { CitationChip } from "@/components/review/citation-chip";
import { Card, CardContent } from "@/components/ui/card";
import { SeverityBadge } from "@/components/ui/status-pills";
import { formatRatioPercent } from "@/lib/format";
import { findingCategoryLabel, findingSourceLabel, humanizeCode } from "@/lib/labels";
import { formatDocTypeLabel } from "@/lib/policy-utils";
import { formatFindingValue } from "@/lib/review-utils";
import { FindingSource, Severity, type FindingView } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface FindingCardProps {
  finding: FindingView;
  selected?: boolean;
  activePage?: number | null;
  onSelect?: () => void;
  onSelectPage?: (pageNumber: number, quote?: string | null) => void;
  onSelectManifest?: (field?: string | null) => void;
}

const SEVERITY_ACCENT_BORDER: Record<Severity, string> = {
  [Severity.CRITICAL]: "border-l-4 border-l-[#DC2626]",
  [Severity.HIGH]: "border-l-4 border-l-[#D97706]",
  [Severity.MEDIUM]: "border-l-4 border-l-[#0284C7]",
  [Severity.LOW]: "border-l-4 border-l-[#64748B]",
};

const SOURCE_META: Record<
  FindingSource,
  { label: string; classes: string; icon: typeof Code2 }
> = {
  [FindingSource.RULE]: {
    label: findingSourceLabel("RULE"),
    classes: "border-indigo-200 bg-indigo-50 text-indigo-800",
    icon: Code2,
  },
  [FindingSource.AI]: {
    label: findingSourceLabel("AI"),
    classes: "border-sky-200 bg-sky-50 text-sky-800",
    icon: Bot,
  },
  [FindingSource.SYSTEM]: {
    label: findingSourceLabel("SYSTEM"),
    classes: "border-amber-800/30 bg-amber-100 text-[#7C2D12]",
    icon: ShieldAlert,
  },
};

const MAX_INLINE_CITATIONS = 5;

const VALUE_KEY_LABELS: Record<string, string> = {
  doc_type: "Document",
  difference_pct: "Difference",
  error_class: "Error type",
  node: "Step",
};

function valueKeyLabel(key: string): string {
  return VALUE_KEY_LABELS[key] ?? humanizeCode(key);
}

function valueDisplay(key: string, raw: string): string {
  if (key === "doc_type" || key.endsWith("_doc_type")) {
    return formatDocTypeLabel(raw);
  }
  return formatFindingValue(key, raw);
}

export function FindingCard({
  finding,
  selected = false,
  activePage = null,
  onSelect,
  onSelectPage,
  onSelectManifest,
}: FindingCardProps) {
  const [citationsExpanded, setCitationsExpanded] = useState(false);

  const sourceMeta = SOURCE_META[finding.source] ?? SOURCE_META[FindingSource.RULE];
  const SourceIcon = sourceMeta.icon;
  const valueEntries = Object.entries(finding.values ?? {});
  const citations = finding.citations ?? [];
  const hasOverflowCitations = citations.length > MAX_INLINE_CITATIONS;
  const visibleCitations = citationsExpanded
    ? citations
    : citations.slice(0, MAX_INLINE_CITATIONS);

  return (
    <Card
      data-finding-id={finding.id}
      data-selected={selected ? "true" : "false"}
      onClick={onSelect}
      className={cn(
        "transition-shadow",
        SEVERITY_ACCENT_BORDER[finding.severity],
        selected && "ring-2 ring-blue-700/70 shadow-sm",
      )}
    >
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <SeverityBadge severity={finding.severity} />
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold",
                sourceMeta.classes,
              )}
            >
              <SourceIcon className="h-3 w-3" aria-hidden="true" />
              <span>{sourceMeta.label}</span>
            </span>
            <span
              className="font-mono text-[10px] text-ink-muted"
              title="Reference code (audit trail)"
            >
              {finding.code}
            </span>
            {finding.policy_rule_id ? (
              <span className="rounded border border-border-subtle bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                {finding.policy_rule_id}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-ink-muted">
            {finding.confidence ? (
              <span>Confidence {formatRatioPercent(finding.confidence, 0)}</span>
            ) : null}
            <span>{findingCategoryLabel(finding.category)}</span>
          </div>
        </div>

        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-ink-primary">{finding.title}</h3>
          <p className="text-xs leading-relaxed text-ink-secondary">{finding.description}</p>
        </div>

        {valueEntries.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {valueEntries.map(([key, val]) => (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded border border-border-subtle bg-slate-50 px-2 py-0.5 text-[11px]"
              >
                <span className="text-ink-secondary">{valueKeyLabel(key)}:</span>
                <span className="font-mono font-semibold text-ink-primary">
                  {valueDisplay(key, String(val))}
                </span>
              </span>
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-2.5">
          <span className="mr-1 text-[11px] font-medium text-ink-muted">Evidence:</span>
          {visibleCitations.length === 0 ? (
            <span className="text-[11px] text-ink-muted">No evidence references recorded.</span>
          ) : (
            visibleCitations.map((citation, idx) => (
              <CitationChip
                key={`${finding.id}-cit-${idx}`}
                citation={citation}
                activePage={activePage}
                onSelectPage={onSelectPage}
                onSelectManifest={onSelectManifest}
              />
            ))
          )}
          {hasOverflowCitations ? (
            <button
              type="button"
              aria-expanded={citationsExpanded}
              onClick={(e) => {
                e.stopPropagation();
                setCitationsExpanded((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-ink-secondary hover:bg-slate-100 hover:text-ink-primary"
            >
              {citationsExpanded ? (
                <>
                  <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  <span>Show fewer</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  <span>+{citations.length - MAX_INLINE_CITATIONS} more</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
