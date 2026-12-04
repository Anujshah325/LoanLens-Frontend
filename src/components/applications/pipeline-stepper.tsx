"use client";

import { AlertTriangle, CheckCircle2, Clock, FileWarning, Layers, Loader2 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { shortChecksum, formatUtcTimestamp } from "@/lib/format";
import { formatDocTypeLabel } from "@/lib/policy-utils";
import {
  ApplicationStatus,
  SubmissionFileStatus,
  SubmissionStatus,
  type ApplicationView,
  type SubmissionView,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type StageState = "done" | "active" | "failed" | "pending";

function resolveStages(
  app: ApplicationView,
  latestSub: SubmissionView | undefined,
): Array<{ key: string; label: string; detail: string; state: StageState }> {
  const status = app.status;
  const subStatus = latestSub?.status;
  const isTerminal =
    status === ApplicationStatus.REFERRED_FOR_SANCTION || status === ApplicationStatus.REJECTED;

  if (status === ApplicationStatus.DRAFT) {
    return [
      { key: "intake", label: "1. Draft & Documents", detail: "Upload required files", state: "active" },
      { key: "ingest", label: "2. Ingestion & Extraction", detail: "Awaiting completion", state: "pending" },
      { key: "analysis", label: "3. Analysis Workflow", detail: "Queued after extraction", state: "pending" },
      { key: "review", label: "4. Review & Decision", detail: "Human gate", state: "pending" },
    ];
  }

  if (status === ApplicationStatus.FAILED) {
    const failedInAnalysis = subStatus === SubmissionStatus.PROCESSED;
    return [
      { key: "intake", label: "1. Draft & Documents", detail: "Files received", state: "done" },
      {
        key: "ingest",
        label: "2. Ingestion & Extraction",
        detail: failedInAnalysis ? "Processed" : latestSub?.failure_code ?? "Ingestion failed",
        state: failedInAnalysis ? "done" : "failed",
      },
      {
        key: "analysis",
        label: "3. Analysis Workflow",
        detail: failedInAnalysis ? "Analysis run failed" : "Not started",
        state: failedInAnalysis ? "failed" : "pending",
      },
      { key: "review", label: "4. Review & Decision", detail: "Retry or re-upload required", state: "pending" },
    ];
  }

  if (status === ApplicationStatus.SUBMITTED || status === ApplicationStatus.PROCESSING) {
    const processed = subStatus === SubmissionStatus.PROCESSED;
    return [
      { key: "intake", label: "1. Draft & Documents", detail: `Sub v${latestSub?.version_no ?? 1} received`, state: "done" },
      {
        key: "ingest",
        label: "2. Ingestion & Extraction",
        detail: processed ? "Pages & tables extracted" : "Validating, splitting & extracting",
        state: processed ? "done" : "active",
      },
      {
        key: "analysis",
        label: "3. Analysis Workflow",
        detail: processed ? "Classifying, metrics, reconciling & tiering" : "Waiting for ingestion",
        state: processed ? "active" : "pending",
      },
      { key: "review", label: "4. Review & Decision", detail: "Human gate", state: "pending" },
    ];
  }

  return [
    { key: "intake", label: "1. Draft & Documents", detail: `Sub v${latestSub?.version_no ?? 1}`, state: "done" },
    { key: "ingest", label: "2. Ingestion & Extraction", detail: "Processed", state: "done" },
    { key: "analysis", label: "3. Analysis Workflow", detail: "Tiered & ready", state: "done" },
    {
      key: "review",
      label: "4. Review & Decision",
      detail: isTerminal ? `Final: ${status}` : "Awaiting underwriter decision",
      state: isTerminal ? "done" : "active",
    },
  ];
}

export function PipelineStepperAndSubmissions({
  application,
  submissions,
  isLoading,
}: {
  application: ApplicationView;
  submissions: SubmissionView[];
  isLoading: boolean;
}) {
  const latestSub = submissions[0];
  const stages = resolveStages(application, latestSub);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Pipeline Progress</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-3 md:grid-cols-4">
            {stages.map((st) => (
              <li
                key={st.key}
                className={cn(
                  "rounded-lg border p-3 text-xs",
                  st.state === "done" && "border-emerald-200 bg-emerald-50/50",
                  st.state === "active" && "border-sky-200 bg-sky-50/70",
                  st.state === "failed" && "border-red-200 bg-red-50/70",
                  st.state === "pending" && "border-border-subtle bg-canvas",
                )}
              >
                <div className="flex items-center gap-1.5 font-semibold text-ink-primary">
                  {st.state === "done" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  ) : st.state === "active" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-700" aria-hidden="true" />
                  ) : st.state === "failed" ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  )}
                  <span>{st.label}</span>
                </div>
                <p className="mt-1 text-[11px] text-ink-secondary">{st.detail}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Submission Versions ({submissions.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-5 text-xs text-ink-muted">Loading submissions...</div>
          ) : submissions.length === 0 ? (
            <div className="p-5 text-xs text-ink-secondary">
              No submissions uploaded yet. Click &ldquo;Documents &amp; Upload&rdquo; to add the
              borrower&apos;s documents.
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {submissions.map((sub) => (
                <div key={sub.id} className="space-y-2.5 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-ink-primary">
                        Submission v{sub.version_no}
                      </span>
                      <span
                        className={cn(
                          "rounded border px-2 py-0.5 font-mono text-[11px] font-medium",
                          sub.status === SubmissionStatus.PROCESSED &&
                            "border-emerald-200 bg-emerald-50 text-emerald-800",
                          sub.status === SubmissionStatus.FAILED &&
                            "border-red-200 bg-red-50 text-red-800",
                          sub.status === SubmissionStatus.SUPERSEDED &&
                            "border-slate-200 bg-slate-100 text-slate-600",
                          (sub.status === SubmissionStatus.RECEIVED ||
                            sub.status === SubmissionStatus.PROCESSING ||
                            sub.status === SubmissionStatus.PENDING_UPLOAD) &&
                            "border-sky-200 bg-sky-50 text-sky-800",
                        )}
                      >
                        {sub.status}
                      </span>
                      {sub.carried_forward_from ? (
                        <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] text-blue-800">
                          Carried forward
                        </span>
                      ) : null}
                    </div>
                    <div className="font-mono text-[11px] text-ink-muted">
                      {sub.file_count} file(s)
                      {sub.page_count !== null ? ` · ${sub.page_count} pages` : ""}
                      {sub.set_checksum ? ` · sha256:${shortChecksum(sub.set_checksum)}` : ""}
                      {` · ${formatUtcTimestamp(sub.created_at)}`}
                    </div>
                  </div>

                  {sub.failure_code ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                    >
                      <FileWarning className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <div>
                        <span className="font-mono font-semibold">{sub.failure_code}</span>
                        {sub.failure_message ? ` — ${sub.failure_message}` : ""}
                      </div>
                    </div>
                  ) : null}

                  {sub.files.length > 0 ? (
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {sub.files.map((f) => (
                        <div
                          key={f.id}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded border px-3 py-1.5 text-xs",
                            f.status === SubmissionFileStatus.INVALID
                              ? "border-red-200 bg-red-50/60"
                              : "border-border-subtle bg-canvas",
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink-primary">
                              {f.original_filename ?? f.id.slice(0, 8)}
                            </p>
                            <p className="truncate font-mono text-[11px] text-ink-muted">
                              {f.declared_doc_type
                                ? formatDocTypeLabel(f.declared_doc_type)
                                : "Combined (Auto-Split)"}
                              {f.page_count !== null && f.first_page_number !== null
                                ? ` · p.${f.first_page_number}–${f.first_page_number + f.page_count - 1}`
                                : ""}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 font-mono text-[11px] font-medium",
                              f.status === SubmissionFileStatus.INVALID
                                ? "text-red-700"
                                : "text-ink-secondary",
                            )}
                          >
                            {f.failure_code ?? f.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
