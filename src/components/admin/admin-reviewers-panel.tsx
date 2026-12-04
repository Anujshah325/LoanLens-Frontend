"use client";

import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { CreateReviewerDialog } from "@/components/admin/create-reviewer-dialog";
import { DeactivateReviewerDialog } from "@/components/admin/deactivate-reviewer-dialog";
import {
  OneTimeKeyModal,
  type RevealedReviewerKey,
} from "@/components/admin/one-time-key-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { formatRelativeAge, formatUtcTimestamp, shortUuid } from "@/lib/format";
import { useReviewersInfinite, useRotateReviewerKey, useSession } from "@/lib/queries";
import { ReviewerRole, type ReviewerView, type ReviewerWithApiKeyResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const ROLE_BADGE_CLASSES: Record<ReviewerRole, string> = {
  [ReviewerRole.ADMIN]: "border-blue-200 bg-blue-50 text-blue-800",
  [ReviewerRole.UNDERWRITER]: "border-emerald-200 bg-emerald-50 text-emerald-800",
  [ReviewerRole.INTAKE]: "border-slate-200 bg-slate-100 text-slate-700",
};

export function AdminReviewersPanel() {
  const { data: session } = useSession();
  const currentReviewerId = session?.reviewer?.id ?? null;

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useReviewersInfinite(50);

  const rotateKey = useRotateReviewerKey();
  const resetRotateMutation = rotateKey.reset;

  const [createOpen, setCreateOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<ReviewerView | null>(null);
  const [revealedKey, setRevealedKey] = useState<RevealedReviewerKey | null>(null);
  const [rotatingReviewerId, setRotatingReviewerId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      setRevealedKey(null);
      resetRotateMutation();
    };
  }, [resetRotateMutation]);

  const reviewers = useMemo<ReviewerView[]>(() => {
    if (!data?.pages) {
      return [];
    }
    return data.pages.flatMap((page) => page.items);
  }, [data?.pages]);

  const activeCount = useMemo(
    () => reviewers.filter((reviewer) => reviewer.is_active).length,
    [reviewers],
  );

  const activeAdminCount = useMemo(
    () =>
      reviewers.filter(
        (reviewer) => reviewer.is_active && reviewer.role === ReviewerRole.ADMIN,
      ).length,
    [reviewers],
  );

  const handleCloseOneTimeKey = useCallback(() => {
    setRevealedKey(null);
    resetRotateMutation();
  }, [resetRotateMutation]);

  function handleProvisioned(created: ReviewerWithApiKeyResponse) {
    setCreateOpen(false);
    setActionError(null);
    setStatusNotice(null);
    setRevealedKey({
      reviewerId: created.id,
      displayName: created.display_name,
      role: created.role,
      mode: "created",
      apiKey: created.api_key,
    });
  }

  async function handleRotateKey(reviewer: ReviewerView) {
    setActionError(null);
    setStatusNotice(null);
    setRotatingReviewerId(reviewer.id);
    try {
      const rotated = await rotateKey.mutateAsync(reviewer.id);
      resetRotateMutation();
      setRevealedKey({
        reviewerId: rotated.id,
        displayName: rotated.display_name,
        role: rotated.role,
        mode: "rotated",
        apiKey: rotated.api_key,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(formatApiErrorMessage(err));
      } else {
        setActionError(`Unable to rotate API key for ${reviewer.display_name}. Please try again.`);
      }
    } finally {
      setRotatingReviewerId(null);
    }
  }

  function handleDeactivated(updated: ReviewerView) {
    setDeactivateTarget(null);
    setActionError(null);
    setStatusNotice(`Deactivated ${updated.display_name} — credential revoked immediately.`);
  }

  const listErrorMessage =
    isError && error instanceof ApiError
      ? formatApiErrorMessage(error)
      : isError
        ? "Unable to load reviewer directory."
        : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
              Team &amp; API Key Management
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ADMIN
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
            Provision lender reviewers, issue one-time API keys, rotate credentials, and revoke
            access immediately.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => {
            setActionError(null);
            setStatusNotice(null);
            setCreateOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Provision Reviewer</span>
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-xs font-medium text-ink-secondary">Loaded Reviewers</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-ink-primary">
                {reviewers.length}
              </p>
            </div>
            <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-xs font-medium text-ink-secondary">Active Credentials</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-700">
                {activeCount}
              </p>
            </div>
            <KeyRound className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between py-3.5">
            <div>
              <p className="text-xs font-medium text-ink-secondary">Active Admins</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-blue-700">
                {activeAdminCount}
              </p>
            </div>
            <ShieldCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
          </CardContent>
        </Card>
      </div>

      {statusNotice ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs font-medium text-emerald-800 hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-medium text-red-800 hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Reviewer Directory</CardTitle>
            <p className="mt-0.5 text-xs text-ink-secondary">
              API keys are HMAC-SHA256 hashed server-side and shown once upon creation or rotation.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void refetch()}
            disabled={isLoading}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 px-5 py-6">
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="h-11 animate-pulse rounded-md border border-slate-100 bg-slate-100/80"
                />
              ))}
            </div>
          ) : listErrorMessage ? (
            <div className="flex flex-col items-center gap-3 px-5 py-10 text-center">
              <AlertCircle className="h-6 w-6 text-red-600" aria-hidden="true" />
              <p className="text-sm text-red-800" role="alert">
                {listErrorMessage}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
                Retry
              </Button>
            </div>
          ) : reviewers.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-ink-primary">No reviewers provisioned yet.</p>
              <p className="mt-1 text-xs text-ink-secondary">
                Provision your first reviewer to generate a one-time API credential.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-ink-secondary">
                    <th scope="col" className="px-5 py-3">
                      Display Name
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Email
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Role
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Last Used
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Created
                    </th>
                    <th scope="col" className="px-5 py-3 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reviewers.map((reviewer) => {
                    const isSelf = currentReviewerId === reviewer.id;
                    const isRotatingThis = rotatingReviewerId === reviewer.id;
                    const actionsDisabled = !reviewer.is_active || rotatingReviewerId !== null;

                    return (
                      <tr
                        key={reviewer.id}
                        className={cn(
                          "transition-colors hover:bg-slate-50/70",
                          !reviewer.is_active && "bg-slate-50/50 text-ink-muted",
                        )}
                      >
                        <td className="px-5 py-3.5 align-middle">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "font-medium",
                                reviewer.is_active ? "text-ink-primary" : "text-ink-secondary",
                              )}
                            >
                              {reviewer.display_name}
                            </span>
                            {isSelf ? (
                              <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                You
                              </span>
                            ) : null}
                          </div>
                          <div
                            className="mt-0.5 font-mono text-xs text-ink-muted"
                            title={reviewer.id}
                          >
                            {shortUuid(reviewer.id)}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-middle text-xs text-ink-secondary">
                          {reviewer.email ?? <span className="text-ink-muted">—</span>}
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                              ROLE_BADGE_CLASSES[reviewer.role],
                            )}
                          >
                            {reviewer.role}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          {reviewer.is_active ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              Active
                            </span>
                          ) : (
                            <span
                              title={
                                reviewer.deactivated_at
                                  ? `Deactivated ${formatUtcTimestamp(reviewer.deactivated_at)}`
                                  : undefined
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                            >
                              <ShieldOff className="h-3 w-3" aria-hidden="true" />
                              Deactivated
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-middle text-xs text-ink-secondary">
                          {reviewer.last_used_at ? (
                            <span title={formatUtcTimestamp(reviewer.last_used_at)}>
                              {formatRelativeAge(reviewer.last_used_at)}
                            </span>
                          ) : (
                            <span className="text-ink-muted">Never</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-middle font-mono text-xs text-ink-secondary">
                          {formatUtcTimestamp(reviewer.created_at)}
                        </td>

                        <td className="px-5 py-3.5 align-middle text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={actionsDisabled}
                              aria-label={`Rotate Key — ${reviewer.display_name}`}
                              onClick={() => void handleRotateKey(reviewer)}
                            >
                              {isRotatingThis ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  <span>Rotating…</span>
                                </>
                              ) : (
                                <>
                                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Rotate Key</span>
                                </>
                              )}
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={actionsDisabled}
                              aria-label={`Deactivate — ${reviewer.display_name}`}
                              onClick={() => {
                                setActionError(null);
                                setStatusNotice(null);
                                setDeactivateTarget(reviewer);
                              }}
                              className="border-red-200 text-red-700 hover:bg-red-50 disabled:border-slate-200 disabled:text-slate-400"
                            >
                              <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Deactivate</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {reviewers.length > 0 ? (
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/50 px-5 py-3">
              <p className="text-xs text-ink-secondary">
                Showing <span className="font-mono font-medium">{reviewers.length}</span>{" "}
                {reviewers.length === 1 ? "reviewer" : "reviewers"}
                {hasNextPage ? " (more available)" : ""}
              </p>

              {hasNextPage ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isFetchingNextPage}
                  onClick={() => void fetchNextPage()}
                >
                  {isFetchingNextPage ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Loading more…</span>
                    </>
                  ) : (
                    <span>Load More</span>
                  )}
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <CreateReviewerDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onProvisioned={handleProvisioned}
      />

      <DeactivateReviewerDialog
        reviewer={deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onDeactivated={handleDeactivated}
      />

      <OneTimeKeyModal revealed={revealedKey} onClose={handleCloseOneTimeKey} />
    </div>
  );
}
