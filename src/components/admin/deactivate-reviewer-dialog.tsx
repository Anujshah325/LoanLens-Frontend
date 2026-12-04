"use client";

import { AlertCircle, Loader2, ShieldOff, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { shortUuid } from "@/lib/format";
import { useDeactivateReviewer } from "@/lib/queries";
import type { ReviewerView } from "@/lib/types";

export interface DeactivateReviewerDialogProps {
  reviewer: ReviewerView | null;
  onClose: () => void;
  onDeactivated: (updated: ReviewerView) => void;
}

export function DeactivateReviewerDialog({
  reviewer,
  onClose,
  onDeactivated,
}: DeactivateReviewerDialogProps) {
  const deactivateMutation = useDeactivateReviewer();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setErrorMessage(null);
    deactivateMutation.reset();
    // Reset error state when the target reviewer changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewer?.id]);

  useEffect(() => {
    if (!reviewer) {
      return;
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !deactivateMutation.isPending) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [reviewer, onClose, deactivateMutation.isPending]);

  if (!reviewer) {
    return null;
  }

  async function handleConfirm() {
    if (!reviewer) {
      return;
    }
    setErrorMessage(null);
    try {
      const updated = await deactivateMutation.mutateAsync(reviewer.id);
      onDeactivated(updated);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(formatApiErrorMessage(err));
      } else {
        setErrorMessage("Failed to deactivate reviewer. Please try again.");
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={() => {
        if (!deactivateMutation.isPending) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deactivate-reviewer-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-700">
              <ShieldOff className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="deactivate-reviewer-title" className="text-base font-semibold text-ink-primary">
                Deactivate Reviewer
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Immediate API credential revocation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deactivateMutation.isPending}
            aria-label="Close deactivate confirmation dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3.5 px-5 py-4 text-sm text-ink-secondary">
          <p className="leading-relaxed">
            Deactivate <span className="font-semibold text-ink-primary">{reviewer.display_name}</span>{" "}
            (<span className="font-mono text-xs">{reviewer.role}</span>, ID{" "}
            <span className="font-mono text-xs">{shortUuid(reviewer.id)}</span>)?
          </p>

          <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-ink-secondary">
            <li>Key invalidation is immediate across all active workbench sessions and API callers.</li>
            <li>
              Historical decisions and audit events attributed to this reviewer remain permanently in
              the audit chain.
            </li>
            <li>The last remaining active ADMIN cannot be deactivated.</li>
          </ul>

          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={deactivateMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => void handleConfirm()}
            disabled={deactivateMutation.isPending}
          >
            {deactivateMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Deactivating…</span>
              </>
            ) : (
              <span>Confirm Deactivate</span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
