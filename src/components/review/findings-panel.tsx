"use client";

import { FilterX, Keyboard, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { FindingCard } from "@/components/review/finding-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { useFindings } from "@/lib/queries";
import { countFindingsBySeverity, sortFindingsBySeverity } from "@/lib/review-utils";
import { FindingSource, Severity, type FindingView } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface FindingsPanelProps {
  applicationId: string;
  analysisRunId?: string | null;
  initialFindings: FindingView[];
  activePage?: number | null;
  onSelectPage: (pageNumber: number, quote?: string | null) => void;
  onSelectManifest: () => void;
}

const SEVERITY_ORDER: readonly Severity[] = [
  Severity.CRITICAL,
  Severity.HIGH,
  Severity.MEDIUM,
  Severity.LOW,
];

const SEVERITY_PILL_STYLES: Record<Severity, { active: string; inactive: string }> = {
  [Severity.CRITICAL]: {
    active: "border-red-600 bg-red-600 text-white",
    inactive: "border-red-200 bg-red-50 text-red-800 hover:bg-red-100",
  },
  [Severity.HIGH]: {
    active: "border-amber-600 bg-amber-600 text-white",
    inactive: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
  },
  [Severity.MEDIUM]: {
    active: "border-sky-600 bg-sky-600 text-white",
    inactive: "border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100",
  },
  [Severity.LOW]: {
    active: "border-slate-600 bg-slate-600 text-white",
    inactive: "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200",
  },
};

const SOURCE_OPTIONS: Array<{ label: string; value: FindingSource | null }> = [
  { label: "All sources", value: null },
  { label: "Rule checks", value: FindingSource.RULE },
  { label: "AI review", value: FindingSource.AI },
  { label: "System", value: FindingSource.SYSTEM },
];

function isEditableElement(target: EventTarget | null): boolean {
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

function isInteractiveKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === "BUTTON" || tag === "A" || tag === "SUMMARY") {
    return true;
  }
  return Boolean(target.closest("button, a, [role='button'], [role='tab'], summary"));
}

export function FindingsPanel({
  applicationId,
  analysisRunId,
  initialFindings,
  activePage = null,
  onSelectPage,
  onSelectManifest,
}: FindingsPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<Severity | null>(null);
  const [sourceFilter, setSourceFilter] = useState<FindingSource | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const listRef = useRef<HTMLDivElement | null>(null);

  const findingsQuery = useFindings(applicationId, {
    runId: analysisRunId,
    severity: severityFilter,
    source: sourceFilter,
    initialFindings,
  });

  const sortedFindings = useMemo(
    () => sortFindingsBySeverity(findingsQuery.data ?? []),
    [findingsQuery.data],
  );

  const baselineCounts = useMemo(
    () => countFindingsBySeverity(initialFindings),
    [initialFindings],
  );

  const clampedSelectedIndex =
    sortedFindings.length > 0 ? Math.min(selectedIndex, sortedFindings.length - 1) : -1;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isEditableElement(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (sortedFindings.length === 0) {
        return;
      }
      if (event.key === "j") {
        event.preventDefault();
        const nextIndex = Math.min(sortedFindings.length - 1, Math.max(0, clampedSelectedIndex) + 1);
        setSelectedIndex(nextIndex);
        const nextFinding = sortedFindings[nextIndex];
        if (nextFinding) {
          listRef.current
            ?.querySelector<HTMLElement>(`[data-finding-item="${nextFinding.id}"]`)
            ?.focus();
        }
      } else if (event.key === "k") {
        event.preventDefault();
        const nextIndex = Math.max(0, clampedSelectedIndex - 1);
        setSelectedIndex(nextIndex);
        const nextFinding = sortedFindings[nextIndex];
        if (nextFinding) {
          listRef.current
            ?.querySelector<HTMLElement>(`[data-finding-item="${nextFinding.id}"]`)
            ?.focus();
        }
      } else if (event.key === "Enter" && !isInteractiveKeyboardTarget(event.target)) {
        const activeFinding = sortedFindings[clampedSelectedIndex];
        const firstCitation = activeFinding?.citations?.[0];
        if (firstCitation?.page_number !== null && firstCitation?.page_number !== undefined) {
          event.preventDefault();
          onSelectPage(firstCitation.page_number, firstCitation.quote ?? null);
        } else if (firstCitation?.field) {
          event.preventDefault();
          onSelectManifest();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [sortedFindings, clampedSelectedIndex, onSelectPage, onSelectManifest]);

  const hasFilters = severityFilter !== null || sourceFilter !== null;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Severity summary and filter">
              {SEVERITY_ORDER.map((sev) => {
                const active = severityFilter === sev;
                const styles = SEVERITY_PILL_STYLES[sev];
                return (
                  <button
                    key={sev}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSeverityFilter((prev) => (prev === sev ? null : sev));
                      setSelectedIndex(0);
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors",
                      active ? styles.active : styles.inactive,
                    )}
                  >
                    <span>{sev}:</span>
                    <span>{baselineCounts[sev]}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-ink-muted">
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Navigate: <kbd className="rounded border px-1 font-mono">j</kbd>/
                <kbd className="rounded border px-1 font-mono">k</kbd> · Open:{" "}
                <kbd className="rounded border px-1 font-mono">Enter</kbd>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Source filter">
              {SOURCE_OPTIONS.map((opt) => {
                const active = sourceFilter === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSourceFilter(opt.value);
                      setSelectedIndex(0);
                    }}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                      active
                        ? "border-blue-700 bg-blue-700 text-white"
                        : "border-border-subtle bg-slate-50 text-ink-secondary hover:bg-slate-100 hover:text-ink-primary",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {hasFilters ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSeverityFilter(null);
                  setSourceFilter(null);
                  setSelectedIndex(0);
                }}
              >
                <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {findingsQuery.isFetching && hasFilters ? (
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-lg border border-border-subtle bg-surface" />
          <div className="h-28 animate-pulse rounded-lg border border-border-subtle bg-surface" />
        </div>
      ) : findingsQuery.isError ? (
        <Card className="border-red-200 bg-red-50/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs text-red-900">
            <span>
              {findingsQuery.error instanceof ApiError
                ? formatApiErrorMessage(findingsQuery.error)
                : "Failed to load filtered findings."}
            </span>
            <Button variant="outline" size="sm" onClick={() => void findingsQuery.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </CardContent>
        </Card>
      ) : sortedFindings.length === 0 ? (
        <Card>
          <CardContent className="px-5 py-8 text-center text-sm text-ink-secondary">
            {hasFilters
              ? "No findings match the active severity and source filters."
              : "No findings emitted for this analysis run."}
          </CardContent>
        </Card>
      ) : (
        <div ref={listRef} className="space-y-3">
          {sortedFindings.map((finding, index) => (
            <div
              key={finding.id}
              data-finding-item={finding.id}
              tabIndex={-1}
              className="rounded-lg focus:outline-none"
            >
              <FindingCard
                finding={finding}
                selected={index === clampedSelectedIndex}
                activePage={activePage}
                onSelect={() => setSelectedIndex(index)}
                onSelectPage={onSelectPage}
                onSelectManifest={() => onSelectManifest()}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
