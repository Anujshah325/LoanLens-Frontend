"use client";

import { Activity } from "lucide-react";
import { useState } from "react";

import { useReadiness } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function HealthBadge() {
  const { data, isError, isLoading } = useReadiness();
  const [open, setOpen] = useState(false);

  const isHealthy =
    !isError &&
    data?.status === "ready" &&
    data.database === "connected" &&
    data.storage === "connected";

  const isDevMemory = isHealthy && data?.checkpointer === "MemorySaver";

  let toneClasses = "border-slate-200 bg-slate-50 text-slate-700";
  let dotClass = "bg-slate-400";
  let label = "Checking API...";

  if (!isLoading) {
    if (!isHealthy) {
      toneClasses = "border-red-200 bg-red-50 text-red-800";
      dotClass = "bg-red-600";
      label = "API Degraded";
    } else if (isDevMemory) {
      toneClasses = "border-amber-200 bg-amber-50 text-amber-900";
      dotClass = "bg-amber-500";
      label = "API Ready (Memory)";
    } else {
      toneClasses = "border-emerald-200 bg-emerald-50 text-emerald-800";
      dotClass = "bg-emerald-600";
      label = "API Ready";
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:opacity-90",
          toneClasses,
        )}
        aria-expanded={open}
        aria-label="Backend readiness status"
      >
        <span className={cn("h-2 w-2 rounded-full", dotClass)} aria-hidden="true" />
        <Activity className="h-3 w-3" aria-hidden="true" />
        <span className="hidden sm:inline">{label}</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Backend readiness details"
          className="absolute right-0 z-50 mt-2 w-64 rounded-lg border border-border-subtle bg-surface p-3 shadow-md"
        >
          <div className="mb-2 flex items-center justify-between border-b border-border-subtle pb-1.5">
            <span className="text-xs font-semibold text-ink-primary">Backend Readiness</span>
            <span className="font-mono text-[11px] text-ink-muted">
              v{data?.version ?? "—"}
            </span>
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-ink-secondary">PostgreSQL</dt>
              <dd className="font-mono font-medium text-ink-primary">
                {data?.database ?? "unreachable"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-secondary">Storage (S3/MinIO)</dt>
              <dd className="font-mono font-medium text-ink-primary">
                {data?.storage ?? "unreachable"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-secondary">Checkpointer</dt>
              <dd className="font-mono font-medium text-ink-primary">
                {data?.checkpointer ?? "uninitialized"}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}
    </div>
  );
}
