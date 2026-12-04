"use client";

import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  History,
  Link2,
  OctagonAlert,
} from "lucide-react";
import { useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatUtcTimestamp, shortChecksum, shortUuid } from "@/lib/format";
import type { AuditChainVerifyResponse, AuditEventView } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface AuditTimelineProps {
  events: AuditEventView[];
  problems?: AuditChainVerifyResponse["problems"];
  isLoading?: boolean;
}

const GENESIS_HASH = "0".repeat(64);

function getEventTypeBadgeClass(eventType: string): string {
  if (eventType.includes("DECISION")) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (eventType.includes("FAILED") || eventType.includes("SUPERSEDED")) {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  if (eventType.includes("ANALYSIS")) {
    return "border-sky-200 bg-sky-50 text-sky-800";
  }
  return "border-slate-200 bg-slate-100 text-slate-800";
}

function formatActorLabel(event: AuditEventView): string {
  if (event.actor_type === "SYSTEM") {
    return event.actor_id.startsWith("system:") ? event.actor_id : `SYSTEM:${event.actor_id}`;
  }
  return `REVIEWER:${shortUuid(event.actor_id)}`;
}

export function AuditTimeline({
  events,
  problems = [],
  isLoading = false,
}: AuditTimelineProps) {
  const [expandedPayloads, setExpandedPayloads] = useState<Record<number, boolean>>({});
  const [copiedHashKey, setCopiedHashKey] = useState<string | null>(null);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="h-16 animate-pulse rounded bg-slate-100" />
          <div className="h-16 animate-pulse rounded bg-slate-100" />
          <div className="h-16 animate-pulse rounded bg-slate-100" />
        </CardContent>
      </Card>
    );
  }

  const orderedEvents = [...events].sort((a, b) => a.seq - b.seq);
  const problemBySeq = new Map<number, string>();
  for (const p of problems) {
    problemBySeq.set(p.seq, p.problem);
  }

  function handleCopyHash(key: string, fullHash: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(fullHash);
    }
    setCopiedHashKey(key);
    setTimeout(() => setCopiedHashKey(null), 1600);
  }

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          <CardTitle>Append-Only Audit Timeline ({orderedEvents.length})</CardTitle>
        </div>
        <span className="text-[11px] text-ink-muted">
          Ordered chronologically by global sequence (#seq)
        </span>
      </CardHeader>

      <CardContent className="p-4">
        {orderedEvents.length === 0 ? (
          <div className="rounded-md border border-border-subtle bg-slate-50 p-6 text-center text-xs text-ink-secondary">
            No audit events recorded for this scope yet.
          </div>
        ) : (
          <ol className="space-y-3">
            {orderedEvents.map((event) => {
              const payloadOpen = Boolean(expandedPayloads[event.seq]);
              const seqProblem = problemBySeq.get(event.seq);
              const payloadKeys = Object.keys(event.payload ?? {});
              const selfCopyKey = `self-${event.seq}`;
              const prevCopyKey = `prev-${event.seq}`;

              return (
                <li
                  key={event.event_id || event.seq}
                  data-audit-seq={event.seq}
                  className={cn(
                    "rounded-md border p-3.5 text-xs",
                    seqProblem
                      ? "border-red-300 bg-red-50/40"
                      : "border-border-subtle bg-surface",
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-primary">
                        #{event.seq}
                      </span>
                      <span
                        className={cn(
                          "rounded border px-2 py-0.5 font-mono text-[11px] font-semibold",
                          getEventTypeBadgeClass(event.event_type),
                        )}
                      >
                        {event.event_type}
                      </span>
                      {seqProblem ? (
                        <span className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-900">
                          <OctagonAlert className="h-3 w-3" aria-hidden="true" />
                          <span>{seqProblem}</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                      <span className="font-mono">{formatActorLabel(event)}</span>
                      <span>·</span>
                      <span>{formatUtcTimestamp(event.occurred_at)}</span>
                    </div>
                  </div>

                  {/* Cryptographic Hash Links */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleCopyHash(selfCopyKey, event.self_hash)}
                      title={`Copy full self_hash: ${event.self_hash}`}
                      className="inline-flex items-center gap-1 rounded border border-border-subtle bg-slate-50 px-2 py-0.5 text-ink-secondary hover:text-ink-primary"
                    >
                      <span>self:{shortChecksum(event.self_hash, 12)}</span>
                      {copiedHashKey === selfCopyKey ? (
                        <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyHash(prevCopyKey, event.prev_hash)}
                      title={`Copy full prev_hash: ${event.prev_hash}`}
                      className="inline-flex items-center gap-1 rounded border border-border-subtle bg-slate-50 px-2 py-0.5 text-ink-secondary hover:text-ink-primary"
                    >
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      <span>
                        prev:
                        {event.prev_hash === GENESIS_HASH
                          ? "GENESIS(0000)"
                          : shortChecksum(event.prev_hash, 12)}
                      </span>
                      {copiedHashKey === prevCopyKey ? (
                        <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>

                    {event.analysis_run_id ? (
                      <span className="text-ink-muted">
                        run:{shortUuid(event.analysis_run_id)}
                      </span>
                    ) : null}
                  </div>

                  {/* Expandable Payload JSON */}
                  <div className="mt-2.5 border-t border-border-subtle pt-2">
                    <button
                      type="button"
                      aria-expanded={payloadOpen}
                      onClick={() =>
                        setExpandedPayloads((prev) => ({
                          ...prev,
                          [event.seq]: !prev[event.seq],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                    >
                      {payloadOpen ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {payloadOpen
                          ? "Hide Event Payload"
                          : `Inspect Event Payload (${payloadKeys.length} keys)`}
                      </span>
                    </button>

                    {payloadOpen ? (
                      <pre className="mt-2 max-h-64 overflow-auto rounded-md border border-border-subtle bg-[#F1F5F9] p-3 font-mono text-[11px] leading-relaxed text-ink-primary">
                        {JSON.stringify(event.payload, null, 2)}
                      </pre>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
