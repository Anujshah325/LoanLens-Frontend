"use client";

import { AlertTriangle, Check, Copy, KeyRound, ShieldAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { shortUuid } from "@/lib/format";
import { ReviewerRole } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface RevealedReviewerKey {
  reviewerId: string;
  displayName: string;
  role: ReviewerRole;
  mode: "created" | "rotated";
  apiKey: string;
}

export interface OneTimeKeyModalProps {
  revealed: RevealedReviewerKey | null;
  onClose: () => void;
}

const ROLE_BADGE_CLASSES: Record<ReviewerRole, string> = {
  [ReviewerRole.ADMIN]: "border-blue-200 bg-blue-50 text-blue-800",
  [ReviewerRole.UNDERWRITER]: "border-emerald-200 bg-emerald-50 text-emerald-800",
  [ReviewerRole.INTAKE]: "border-slate-200 bg-slate-100 text-slate-700",
};

/**
 * Ephemeral one-time API key reveal modal (FD-013, FR-13).
 *
 * Requires explicit acknowledgment before dismissal and clears all local state
 * whenever closed or unmounted so plaintext credentials never linger in DOM/state.
 */
export function OneTimeKeyModal({ revealed, onClose }: OneTimeKeyModalProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setAcknowledged(false);
    setCopied(false);
    setCopyError(null);
  }, [revealed?.reviewerId, revealed?.apiKey]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      setAcknowledged(false);
      setCopied(false);
      setCopyError(null);
    };
  }, []);

  if (!revealed) {
    return null;
  }

  async function handleCopy() {
    if (!revealed) {
      return;
    }
    setCopyError(null);
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(revealed.apiKey);
        setCopied(true);
        if (copyTimerRef.current !== null) {
          clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = setTimeout(() => {
          setCopied(false);
        }, 2500);
      } else {
        setCopyError("Clipboard access is unavailable — select and copy the key manually.");
      }
    } catch {
      setCopyError("Clipboard copy failed — select and copy the key manually.");
    }
  }

  function handleDone() {
    if (!acknowledged) {
      return;
    }
    setAcknowledged(false);
    setCopied(false);
    setCopyError(null);
    onClose();
  }

  const isRotated = revealed.mode === "rotated";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="one-time-key-title"
        className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-amber-200 bg-amber-50 text-amber-800">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="one-time-key-title" className="text-base font-semibold text-ink-primary">
              {isRotated
                ? "API Key Rotated — New One-Time Credential"
                : "Reviewer Provisioned — One-Time API Key"}
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {isRotated
                ? "The previous credential has been revoked immediately."
                : "Share this key securely with the reviewer to enable sign-in."}
            </p>
          </div>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Shown once only</p>
              <p className="mt-0.5 leading-relaxed text-amber-800">
                LoanLens stores only an HMAC-SHA256 hash of this API key. Once you close this dialog,
                the plaintext key cannot be retrieved again — only rotated.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink-primary">{revealed.displayName}</p>
              <p className="font-mono text-xs text-ink-muted" title={revealed.reviewerId}>
                ID: {shortUuid(revealed.reviewerId)}
              </p>
            </div>
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                ROLE_BADGE_CLASSES[revealed.role],
              )}
            >
              {revealed.role}
            </span>
          </div>

          <div>
            <label
              htmlFor="generated-one-time-api-key"
              className="block text-xs font-medium text-ink-secondary"
            >
              One-Time API Key
            </label>
            <div className="mt-1.5 flex items-stretch gap-2">
              <input
                id="generated-one-time-api-key"
                type="text"
                readOnly
                value={revealed.apiKey}
                aria-label="Generated one-time API key"
                onFocus={(e) => e.currentTarget.select()}
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-ink-primary focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => void handleCopy()}
                className="shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Key</span>
                  </>
                )}
              </Button>
            </div>
            {copyError ? (
              <p className="mt-1.5 flex items-center gap-1 text-xs text-amber-800" role="status">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{copyError}</span>
              </p>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs text-ink-primary">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span className="leading-relaxed">
              I have copied and stored this key securely — it cannot be retrieved again
            </span>
          </label>
        </div>

        <div className="flex items-center justify-end border-t border-slate-200 bg-slate-50/60 px-5 py-3">
          <Button type="button" variant="primary" disabled={!acknowledged} onClick={handleDone}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
