"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { StaleRunDialog } from "@/components/review/stale-run-dialog";
import { Button } from "@/components/ui/button";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { formatINR, formatUtcTimestamp, shortUuid } from "@/lib/format";
import { applicationStatusLabel } from "@/lib/labels";
import {
  queryKeys,
  useApplication,
  useSession,
  useSubmitDecision,
} from "@/lib/queries";
import {
  ApplicationStatus,
  DecisionType,
  ReviewerRole,
  type ApplicationView,
  type PolicyDetailView,
  type ReviewPackageView,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export interface DecisionDockProps {
  applicationId: string;
  application: ApplicationView;
  review: ReviewPackageView;
  policyDetail?: PolicyDetailView;
  isSupersededRun: boolean;
  onSwitchToCurrentRun: () => void;
  onReloadLatestReview: () => void;
}

const MAX_COMMENT_CHARS = 2000;

export function DecisionDock({
  applicationId,
  application,
  review,
  policyDetail,
  isSupersededRun,
  onSwitchToCurrentRun,
  onReloadLatestReview,
}: DecisionDockProps) {
  const queryClient = useQueryClient();
  const sessionQuery = useSession();
  const submitMutation = useSubmitDecision(applicationId);

  const [selectedDecision, setSelectedDecision] = useState<DecisionType | null>(null);
  const [comments, setComments] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [decidingPolling, setDecidingPolling] = useState(false);
  const [raceSuperseded, setRaceSuperseded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [focusCommentsTick, setFocusCommentsTick] = useState(0);
  const [staleDialogOpen, setStaleDialogOpen] = useState(false);
  const [staleMessage, setStaleMessage] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (focusCommentsTick > 0 && !confirmOpen) {
      textareaRef.current?.focus();
    }
  }, [confirmOpen, focusCommentsTick]);

  const polledAppQuery = useApplication(applicationId, {
    enabled: decidingPolling,
    refetchIntervalMs: decidingPolling ? 1500 : false,
  });

  useEffect(() => {
    if (!decidingPolling) {
      return;
    }
    const polledStatus = polledAppQuery.data?.status;
    if (!polledStatus) {
      return;
    }
    if (
      polledStatus === ApplicationStatus.REFERRED_FOR_SANCTION ||
      polledStatus === ApplicationStatus.REJECTED
    ) {
      setDecidingPolling(false);
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["applications", "review", applicationId] });
      void queryClient.invalidateQueries({ queryKey: ["applications", "memo", applicationId] });
      void queryClient.invalidateQueries({ queryKey: ["applications", "audit", applicationId] });
    } else if (
      polledStatus === ApplicationStatus.PROCESSING ||
      polledStatus === ApplicationStatus.SUBMITTED
    ) {
      setDecidingPolling(false);
      setRaceSuperseded(true);
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({ queryKey: ["applications", "review", applicationId] });
    }
  }, [applicationId, decidingPolling, polledAppQuery.data?.status, queryClient]);

  const effectiveApp =
    polledAppQuery.data && polledAppQuery.data.id === application.id
      ? polledAppQuery.data
      : application;

  const isTerminalDecided =
    effectiveApp.status === ApplicationStatus.REFERRED_FOR_SANCTION ||
    effectiveApp.status === ApplicationStatus.REJECTED;

  const reviewer = sessionQuery.data?.reviewer ?? null;
  const isCreator = Boolean(reviewer && reviewer.id === effectiveApp.created_by);
  const isAdmin = reviewer?.role === ReviewerRole.ADMIN;
  const isUnderwriter = reviewer?.role === ReviewerRole.UNDERWRITER;
  const commentsRequired = Boolean(review.comments_required);
  const commentsFloor = policyDetail?.content.review.comments_required_from_tier;
  const trimmedComments = comments.trim();

  async function handleConfirmSubmit() {
    if (!selectedDecision) {
      return;
    }
    if (commentsRequired && trimmedComments.length === 0) {
      setErrorMessage("Underwriter comments are required at this risk tier before submitting.");
      setConfirmOpen(false);
      setFocusCommentsTick((n) => n + 1);
      return;
    }

    setErrorMessage(null);
    setRaceSuperseded(false);

    try {
      await submitMutation.mutateAsync({
        decision: selectedDecision,
        comments: trimmedComments.length > 0 ? trimmedComments : null,
        analysis_run_id: review.analysis_run.id,
      });
      setConfirmOpen(false);
      setDecidingPolling(true);
    } catch (err) {
      setConfirmOpen(false);
      if (err instanceof ApiError) {
        if (err.code === "ERR_STALE_ANALYSIS" || err.status === 409 && err.code.includes("STALE")) {
          setStaleMessage(err.message);
          setStaleDialogOpen(true);
          return;
        }
        if (err.code === "ERR_COMMENTS_REQUIRED") {
          setErrorMessage(err.message || "Comments are required for this risk tier.");
          setFocusCommentsTick((n) => n + 1);
          return;
        }
        if (err.code === "ERR_INVALID_STATE" || err.code === "ERR_FORBIDDEN") {
          setErrorMessage(formatApiErrorMessage(err));
          void queryClient.invalidateQueries({
            queryKey: queryKeys.applicationDetail(applicationId),
          });
          void queryClient.invalidateQueries({
            queryKey: ["applications", "review", applicationId],
          });
          return;
        }
        setErrorMessage(formatApiErrorMessage(err));
        return;
      }
      setErrorMessage("Unable to submit decision. Please verify network connectivity and retry.");
    }
  }

  function handleReloadAfterStale() {
    setStaleDialogOpen(false);
    setStaleMessage(null);
    setSelectedDecision(null);
    onReloadLatestReview();
  }

  return (
    <div className="space-y-4 text-xs">
      {/* Compact Application Request Summary */}
      <div className="rounded-md border border-border-subtle bg-slate-50/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-ink-primary">Decision</span>
          <span className="font-mono text-[11px] text-ink-muted">
            Run {shortUuid(review.analysis_run.id)}
          </span>
        </div>
        <p className="mt-1 text-ink-secondary">
          Requested{" "}
          <span className="font-mono font-semibold text-ink-primary">
            {formatINR(effectiveApp.requested_amount, { decimals: 0 })}
          </span>{" "}
          for {effectiveApp.requested_tenure_months} months
        </p>
      </div>

      {/* Race Superseded Warning (202 -> PROCESSING) */}
      {raceSuperseded ? (
        <div
          role="alert"
          className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Decision Not Recorded (New Submission)</p>
              <p className="text-amber-900">
                A newer submission arrived and superseded this analysis before the decision
                finalized.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/applications/${encodeURIComponent(applicationId)}`}>
              <Button variant="outline" size="sm">
                View Live Tracker
              </Button>
            </Link>
            <Button variant="ghost" size="sm" onClick={onReloadLatestReview}>
              Reload Review Package
            </Button>
          </div>
        </div>
      ) : null}

      {/* Polling 202 Settlement Banner */}
      {decidingPolling ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-md border border-sky-200 bg-sky-50 p-3 text-sky-900"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          <div>
            <p className="font-semibold">Recording your decision…</p>
            <p className="text-[11px] text-sky-800">
              Saving it to the audit trail and preparing the final credit memo.
            </p>
          </div>
        </div>
      ) : null}

      {/* Terminal Decision Summary Card */}
      {isTerminalDecided ? (
        <div
          className={cn(
            "space-y-2.5 rounded-md border p-3.5",
            effectiveApp.status === ApplicationStatus.REFERRED_FOR_SANCTION
              ? "border-emerald-200 bg-emerald-50/50 text-emerald-950"
              : "border-red-200 bg-red-50/50 text-red-950",
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {effectiveApp.status === ApplicationStatus.REFERRED_FOR_SANCTION ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
              )}
              <span>
                {(effectiveApp.decision?.decision ??
                  (effectiveApp.status === ApplicationStatus.REFERRED_FOR_SANCTION
                    ? DecisionType.APPROVED
                    : DecisionType.REJECTED)) === DecisionType.APPROVED
                  ? "Approved"
                  : "Rejected"}
              </span>
            </span>
            <Lock className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
          </div>

          <div className="space-y-1 text-[11px]">
            <p>
              Application status:{" "}
              <span className="font-semibold">{applicationStatusLabel(effectiveApp.status)}</span>
            </p>
            {effectiveApp.decision ? (
              <>
                <p>
                  Decided by:{" "}
                  {reviewer && reviewer.id === effectiveApp.decision.reviewer_id ? (
                    <span className="font-semibold">You ({reviewer.display_name})</span>
                  ) : (
                    <span title={effectiveApp.decision.reviewer_id}>
                      Underwriter{" "}
                      <span className="font-mono">
                        {shortUuid(effectiveApp.decision.reviewer_id)}
                      </span>
                    </span>
                  )}
                </p>
                <p>Decided on {formatUtcTimestamp(effectiveApp.decision.decided_at)}</p>
                {effectiveApp.decision.comments ? (
                  <div className="mt-2 rounded border border-border-subtle bg-surface/80 p-2 text-ink-primary">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                      Reason given
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">{effectiveApp.decision.comments}</p>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : isSupersededRun ? (
        <div className="space-y-2.5 rounded-md border border-amber-300 bg-amber-50/70 p-3.5 text-amber-950">
          <p className="font-semibold">You are viewing an older analysis</p>
          <p className="text-amber-900">Switch to the latest analysis to record a decision.</p>
          <Button variant="outline" size="sm" onClick={onSwitchToCurrentRun}>
            Switch to latest analysis
          </Button>
        </div>
      ) : effectiveApp.status !== ApplicationStatus.IN_REVIEW ? (
        <div className="rounded-md border border-border-subtle bg-slate-50 p-3.5 text-ink-secondary">
          A decision can be recorded once the application is in review. Current status:{" "}
          <span className="font-semibold">{applicationStatusLabel(effectiveApp.status)}</span>.
        </div>
      ) : sessionQuery.isLoading ? (
        <div className="h-28 animate-pulse rounded-md bg-slate-100" />
      ) : isAdmin ? (
        <div
          role="note"
          className="flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50/60 p-3.5 text-sky-950"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
          <p>
            You are viewing as an administrator. Only underwriters can record decisions.
          </p>
        </div>
      ) : !isUnderwriter ? (
        <div
          role="note"
          className="rounded-md border border-amber-200 bg-amber-50/60 p-3.5 text-amber-950"
        >
          Only underwriters can record decisions.
        </div>
      ) : isCreator ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50/70 p-3.5 text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p>
            You created this application, so a different underwriter must decide it (separation of
            duties).
          </p>
        </div>
      ) : (
        /* Eligible Underwriter Active Decision Form (FR-09 strict neutrality) */
        <form
          className="space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!selectedDecision) {
              setErrorMessage("Please select Approve or Reject before submitting.");
              return;
            }
            if (commentsRequired && trimmedComments.length === 0) {
              setErrorMessage("Comments are required for this risk tier.");
              textareaRef.current?.focus();
              return;
            }
            setErrorMessage(null);
            setConfirmOpen(true);
          }}
        >
          <fieldset className="space-y-2" disabled={decidingPolling || submitMutation.isPending}>
            <legend className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
              Your decision
            </legend>

            <div className="grid grid-cols-2 gap-2">
              <label
                className={cn(
                  "flex cursor-pointer flex-col gap-1 rounded-md border p-2.5 transition-colors",
                  selectedDecision === DecisionType.APPROVED
                    ? "border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600"
                    : "border-border-subtle bg-surface hover:bg-slate-50",
                )}
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="underwriter-decision"
                    value={DecisionType.APPROVED}
                    checked={selectedDecision === DecisionType.APPROVED}
                    onChange={() => {
                      setSelectedDecision(DecisionType.APPROVED);
                      setErrorMessage(null);
                    }}
                    className="accent-emerald-700"
                  />
                  <span className="font-semibold text-ink-primary">Approve</span>
                </div>
                <span className="pl-5 text-[11px] text-ink-secondary">
                  Refer for sanction
                </span>
              </label>

              <label
                className={cn(
                  "flex cursor-pointer flex-col gap-1 rounded-md border p-2.5 transition-colors",
                  selectedDecision === DecisionType.REJECTED
                    ? "border-red-600 bg-red-50/70 ring-1 ring-red-600"
                    : "border-border-subtle bg-surface hover:bg-slate-50",
                )}
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="radio"
                    name="underwriter-decision"
                    value={DecisionType.REJECTED}
                    checked={selectedDecision === DecisionType.REJECTED}
                    onChange={() => {
                      setSelectedDecision(DecisionType.REJECTED);
                      setErrorMessage(null);
                    }}
                    className="accent-red-700"
                  />
                  <span className="font-semibold text-ink-primary">Reject</span>
                </div>
                <span className="pl-5 text-[11px] text-ink-secondary">
                  Decline the application
                </span>
              </label>
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <label
                htmlFor="decision-comments"
                className="font-medium text-ink-primary"
              >
                Comments
              </label>
              {commentsRequired ? (
                <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                  {commentsFloor
                    ? `Required at Tier ${commentsFloor} and above`
                    : "Required for this risk tier"}
                </span>
              ) : (
                <span className="text-[11px] text-ink-muted">Optional at this tier</span>
              )}
            </div>

            <textarea
              ref={textareaRef}
              id="decision-comments"
              rows={4}
              maxLength={MAX_COMMENT_CHARS}
              value={comments}
              disabled={decidingPolling || submitMutation.isPending}
              onChange={(e) => {
                setComments(e.target.value);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="Explain your decision: revenue, EMIs, policy exceptions, document observations…"
              className="w-full rounded-md border border-border-strong bg-surface p-2.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
            <div className="flex justify-end font-mono text-[10px] text-ink-muted">
              {comments.length} / {MAX_COMMENT_CHARS}
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-900"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={
              selectedDecision === null ||
              (commentsRequired && trimmedComments.length === 0) ||
              submitMutation.isPending ||
              decidingPolling
            }
          >
            Record Final Decision
          </Button>
          {selectedDecision === null ? (
            <p className="text-center text-[11px] text-ink-muted">
              Choose Approve or Reject to continue.
            </p>
          ) : commentsRequired && trimmedComments.length === 0 ? (
            <p className="text-center text-[11px] text-ink-muted">
              Add a comment to continue. It is required for this risk tier.
            </p>
          ) : null}
        </form>
      )}

      {/* Confirmation Modal */}
      {confirmOpen && selectedDecision ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-decision-title"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-lg border border-border-subtle bg-surface p-5 shadow-xl">
            <div className="space-y-1.5">
              <h2 id="confirm-decision-title" className="text-sm font-semibold text-ink-primary">
                Confirm Final Decision
              </h2>
              <p className="text-xs leading-relaxed text-ink-secondary">
                This decision is final and immutable (D-009). Submission records an audit event
                tied to Analysis Run{" "}
                <span className="font-mono font-semibold text-ink-primary">
                  {shortUuid(review.analysis_run.id)}
                </span>{" "}
                and Credit Memo.
              </p>
            </div>

            <div className="space-y-1.5 rounded-md border border-border-subtle bg-slate-50 p-3 text-xs">
              <p>
                Outcome:{" "}
                <span className="font-mono font-semibold text-ink-primary">
                  {selectedDecision === DecisionType.APPROVED
                    ? "APPROVED → Referred for Sanction"
                    : "REJECTED → Application Rejected"}
                </span>
              </p>
              <p className="text-ink-secondary">
                Comments: {trimmedComments ? trimmedComments : "—"}
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={submitMutation.isPending}
                onClick={() => setConfirmOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant={selectedDecision === DecisionType.REJECTED ? "danger" : "primary"}
                size="sm"
                disabled={submitMutation.isPending}
                onClick={() => void handleConfirmSubmit()}
              >
                {submitMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Confirm Decision</span>
                )}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <StaleRunDialog
        open={staleDialogOpen}
        message={staleMessage}
        onReload={handleReloadAfterStale}
        onClose={() => setStaleDialogOpen(false)}
      />
    </div>
  );
}
