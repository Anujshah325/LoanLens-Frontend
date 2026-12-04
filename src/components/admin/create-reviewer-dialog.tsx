"use client";

import { AlertCircle, Loader2, UserPlus, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { useCreateReviewer } from "@/lib/queries";
import { ReviewerRole, type ReviewerWithApiKeyResponse } from "@/lib/types";

export interface CreateReviewerDialogProps {
  open: boolean;
  onClose: () => void;
  onProvisioned: (created: ReviewerWithApiKeyResponse) => void;
}

const ROLE_OPTIONS: Array<{ value: ReviewerRole; label: string; description: string }> = [
  {
    value: ReviewerRole.UNDERWRITER,
    label: "UNDERWRITER",
    description: "Review applications, findings, transactions, and record underwriting decisions.",
  },
  {
    value: ReviewerRole.INTAKE,
    label: "INTAKE",
    description: "Create applications, upload financial PDFs, and trigger analysis runs.",
  },
  {
    value: ReviewerRole.ADMIN,
    label: "ADMIN",
    description: "Full workbench access plus reviewer provisioning, key rotation, and deactivation.",
  },
];

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function CreateReviewerDialog({
  open,
  onClose,
  onProvisioned,
}: CreateReviewerDialogProps) {
  const createReviewer = useCreateReviewer();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ReviewerRole>(ReviewerRole.UNDERWRITER);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setDisplayName("");
    setEmail("");
    setRole(ReviewerRole.UNDERWRITER);
    setFieldError(null);
    setApiError(null);
    createReviewer.reset();
    // Only reset when the dialog transitions open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !createReviewer.isPending) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, createReviewer.isPending]);

  if (!open) {
    return null;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldError(null);
    setApiError(null);

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setFieldError("Display name is required.");
      return;
    }
    if (trimmedName.length > 200) {
      setFieldError("Display name cannot exceed 200 characters.");
      return;
    }

    const trimmedEmail = email.trim();
    if (trimmedEmail) {
      if (trimmedEmail.length > 320 || !SIMPLE_EMAIL_RE.test(trimmedEmail)) {
        setFieldError("Enter a valid email address or leave email blank.");
        return;
      }
    }

    try {
      const created = await createReviewer.mutateAsync({
        display_name: trimmedName,
        email: trimmedEmail || null,
        role,
      });
      createReviewer.reset();
      onProvisioned(created);
    } catch (err) {
      if (err instanceof ApiError) {
        setApiError(formatApiErrorMessage(err));
      } else {
        setApiError("Unable to provision reviewer. Please try again.");
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={() => {
        if (!createReviewer.isPending) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-reviewer-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-700">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="create-reviewer-title" className="text-base font-semibold text-ink-primary">
                Provision Reviewer
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Create a workbench account and generate a one-time API key.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={createReviewer.isPending}
            aria-label="Close provision reviewer dialog"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="space-y-4 px-5 py-4">
            {apiError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{apiError}</span>
              </div>
            ) : null}

            {fieldError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{fieldError}</span>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="reviewer-display-name"
                className="block text-xs font-medium text-ink-primary"
              >
                Display Name <span className="text-red-600">*</span>
              </label>
              <input
                id="reviewer-display-name"
                type="text"
                required
                maxLength={200}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                disabled={createReviewer.isPending}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-ink-primary placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="reviewer-email" className="block text-xs font-medium text-ink-primary">
                Work Email <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <input
                id="reviewer-email"
                type="email"
                maxLength={320}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@lender.example"
                disabled={createReviewer.isPending}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-ink-primary placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="reviewer-role" className="block text-xs font-medium text-ink-primary">
                Role <span className="text-red-600">*</span>
              </label>
              <select
                id="reviewer-role"
                value={role}
                onChange={(e) => setRole(e.target.value as ReviewerRole)}
                disabled={createReviewer.isPending}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-ink-primary focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-50"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-ink-secondary">
                {ROLE_OPTIONS.find((opt) => opt.value === role)?.description}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={createReviewer.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={createReviewer.isPending}>
              {createReviewer.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Provisioning…</span>
                </>
              ) : (
                <span>Create Reviewer</span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
