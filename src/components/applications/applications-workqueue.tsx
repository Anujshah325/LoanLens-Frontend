"use client";

import {
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ApplicationStatusBadge, RiskTierBadge } from "@/components/ui/status-pills";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { formatINR, formatRelativeAge, formatUtcTimestamp, shortUuid } from "@/lib/format";
import {
  isTransientApplicationStatus,
  useApplicationsInfinite,
  usePolicies,
  useRetryApplication,
  useSession,
} from "@/lib/queries";
import { ApplicationStatus, ReviewerRole, type ApplicationView } from "@/lib/types";
import { cn } from "@/lib/utils";

type TabValue = "ALL" | ApplicationStatus;

interface TabDef {
  value: TabValue;
  label: string;
}

const QUEUE_TABS: readonly TabDef[] = [
  { value: ApplicationStatus.IN_REVIEW, label: "Needs Review" },
  { value: ApplicationStatus.PROCESSING, label: "Processing" },
  { value: ApplicationStatus.REFERRED_FOR_SANCTION, label: "Referred" },
  { value: ApplicationStatus.REJECTED, label: "Rejected" },
  { value: ApplicationStatus.FAILED, label: "Failed" },
  { value: "ALL", label: "All" },
];

const DIRECTORY_TABS: readonly TabDef[] = [
  { value: "ALL", label: "All" },
  { value: ApplicationStatus.IN_REVIEW, label: "In Review" },
  { value: ApplicationStatus.PROCESSING, label: "Processing" },
  { value: ApplicationStatus.SUBMITTED, label: "Submitted" },
  { value: ApplicationStatus.DRAFT, label: "Drafts" },
  { value: ApplicationStatus.REFERRED_FOR_SANCTION, label: "Referred" },
  { value: ApplicationStatus.REJECTED, label: "Rejected" },
  { value: ApplicationStatus.FAILED, label: "Failed" },
];

export interface ApplicationsWorkqueueProps {
  mode: "queue" | "directory";
}

export function ApplicationsWorkqueue({ mode }: ApplicationsWorkqueueProps) {
  const { data: session } = useSession();
  const role = session?.reviewer?.role;
  const isIntake = role === ReviewerRole.INTAKE;
  const canCreateOrMutate = role === ReviewerRole.INTAKE || role === ReviewerRole.ADMIN;
  const canReview = role === ReviewerRole.UNDERWRITER || role === ReviewerRole.ADMIN;

  const tabs = mode === "queue" ? QUEUE_TABS : DIRECTORY_TABS;
  const [activeTab, setActiveTab] = useState<TabValue>(
    mode === "queue" ? ApplicationStatus.IN_REVIEW : "ALL",
  );
  const [policyKey, setPolicyKey] = useState<string>("");
  const [minTier, setMinTier] = useState<string>("");
  const [retryError, setRetryError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const isUnfiltered =
    activeTab === (mode === "queue" ? ApplicationStatus.IN_REVIEW : "ALL") &&
    policyKey === "" &&
    minTier === "";

  const { data: policiesData } = usePolicies();
  const retryMutation = useRetryApplication();

  const filters = useMemo(
    () => ({
      status: activeTab === "ALL" ? null : activeTab,
      policyProfileKey: policyKey || null,
      minTier: minTier ? Number(minTier) : null,
      limit: 25,
    }),
    [activeTab, policyKey, minTier],
  );

  const {
    data,
    isLoading,
    isFetching,
    error,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = useApplicationsInfinite(filters);

  const items = useMemo(
    () => data?.pages.flatMap((page) => page.items) ?? [],
    [data],
  );

  const hasTransient = useMemo(
    () => items.some((app) => isTransientApplicationStatus(app.status)),
    [items],
  );

  async function handleRetry(appId: string) {
    setRetryError(null);
    setRetryingId(appId);
    try {
      await retryMutation.mutateAsync(appId);
    } catch (err) {
      setRetryError(
        err instanceof ApiError
          ? formatApiErrorMessage(err)
          : "Failed to re-enqueue application processing.",
      );
    } finally {
      setRetryingId(null);
    }
  }

  function renderRowAction(app: ApplicationView) {
    if (canReview && app.status === ApplicationStatus.IN_REVIEW) {
      return (
        <Link href={`/applications/${app.id}/review`}>
          <Button size="sm">
            <span>Review Case</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </Link>
      );
    }

    if (canCreateOrMutate && app.status === ApplicationStatus.FAILED) {
      const busy = retryingId === app.id && retryMutation.isPending;
      return (
        <Button
          size="sm"
          variant="outline"
          onClick={() => void handleRetry(app.id)}
          disabled={busy}
        >
          <RotateCcw className={cn("h-3.5 w-3.5", busy && "animate-spin")} aria-hidden="true" />
          <span>{busy ? "Retrying..." : "Retry"}</span>
        </Button>
      );
    }

    if (canCreateOrMutate && app.status === ApplicationStatus.DRAFT) {
      return (
        <Link href={`/applications/${app.id}/submit`}>
          <Button size="sm" variant="outline">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload Docs</span>
          </Button>
        </Link>
      );
    }

    return (
      <Link
        href={
          canReview &&
          (app.status === ApplicationStatus.REFERRED_FOR_SANCTION ||
            app.status === ApplicationStatus.REJECTED)
            ? `/applications/${app.id}/review`
            : `/applications/${app.id}`
        }
      >
        <Button size="sm" variant="ghost">
          <span>View</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </Link>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
            {mode === "queue" ? "Underwriter Priority Queue" : "Applications Directory"}
          </h1>
          <p className="text-sm text-ink-secondary">
            {mode === "queue"
              ? "Cases awaiting underwriter decision — prioritized highest risk tier, oldest first."
              : "Track loan applications from draft intake through automated checks and decision."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isIntake ? (
            <span className="rounded-full border border-border-subtle bg-surface px-3 py-1 text-xs font-medium text-ink-secondary">
              Scoped to your created applications
            </span>
          ) : null}
          {hasTransient ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              Live updates (4s)
            </span>
          ) : null}
          {canCreateOrMutate ? (
            <Link href="/applications/new">
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Application</span>
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {/* Status Tabs + Priority Sort Banner + Filter Controls */}
      <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Application status filter">
            {tabs.map((tab) => {
              const selected = activeTab === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.value)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    selected
                      ? "bg-blue-700 text-white"
                      : "text-ink-secondary hover:bg-muted-well hover:text-ink-primary",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === ApplicationStatus.IN_REVIEW ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-900">
              <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
              Priority Order: Risk Tier ↓ · Oldest ↑
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-3">
          <div className="flex items-center gap-2">
            <label htmlFor="filter-profile" className="text-xs font-medium text-ink-secondary">
              Policy
            </label>
            <select
              id="filter-profile"
              value={policyKey}
              onChange={(e) => setPolicyKey(e.target.value)}
              className="h-8 rounded-md border border-border-subtle bg-white px-2.5 text-xs text-ink-primary focus:border-accent focus:outline-none"
            >
              <option value="">All profiles</option>
              {(policiesData?.items ?? []).map((p) => (
                <option key={p.profile_key} value={p.profile_key}>
                  {p.profile_key}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="filter-min-tier" className="text-xs font-medium text-ink-secondary">
              Min Tier
            </label>
            <select
              id="filter-min-tier"
              value={minTier}
              onChange={(e) => setMinTier(e.target.value)}
              className="h-8 rounded-md border border-border-subtle bg-white px-2.5 text-xs text-ink-primary focus:border-accent focus:outline-none"
            >
              <option value="">All tiers</option>
              <option value="2">Tier 2+</option>
              <option value="3">Tier 3+</option>
              <option value="4">Tier 4 only</option>
            </select>
          </div>

          <div className="ml-auto">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", isFetching && "animate-spin")}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </Button>
          </div>
        </div>
      </div>

      {retryError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {retryError}
          </span>
          <button
            type="button"
            onClick={() => setRetryError(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">
              <div className="h-10 animate-pulse rounded bg-muted-well" />
              <div className="h-10 animate-pulse rounded bg-muted-well" />
              <div className="h-10 animate-pulse rounded bg-muted-well" />
            </div>
          ) : error ? (
            <div className="p-6 text-sm text-red-700">
              {error instanceof ApiError ? formatApiErrorMessage(error) : error.message}
            </div>
          ) : items.length === 0 ? (
            <div className="px-6 py-12 text-center">
              {isUnfiltered && mode === "queue" ? (
                <>
                  <p className="text-sm font-medium text-ink-primary">
                    Nothing waiting for review
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    New cases appear here once their documents have been analysed.
                  </p>
                </>
              ) : isUnfiltered ? (
                <>
                  <p className="text-sm font-medium text-ink-primary">No applications yet</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    {canCreateOrMutate
                      ? "Start by creating an application, then upload the borrower's documents."
                      : "Applications created by the intake team will appear here."}
                  </p>
                  {canCreateOrMutate ? (
                    <Link href="/applications/new" className="mt-4 inline-block">
                      <Button size="sm">
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Create your first application</span>
                      </Button>
                    </Link>
                  ) : null}
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-ink-primary">No matching applications</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Try another status tab or clear the filters.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-4"
                    onClick={() => {
                      setActiveTab(mode === "queue" ? ApplicationStatus.IN_REVIEW : "ALL");
                      setPolicyKey("");
                      setMinTier("");
                    }}
                  >
                    Clear filters
                  </Button>
                </>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-muted-well text-[11px] font-semibold tracking-wider text-ink-secondary uppercase">
                    <th className="px-4 py-2.5">Application</th>
                    <th className="px-4 py-2.5">Policy & Sub</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Tier</th>
                    <th className="px-4 py-2.5 text-right">Requested</th>
                    <th className="px-4 py-2.5">Created</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {items.map((app) => (
                    <tr key={app.id} className="hover:bg-canvas/70">
                      <td className="px-4 py-3">
                        <Link
                          href={`/applications/${app.id}`}
                          className="font-medium text-ink-primary hover:text-accent hover:underline"
                        >
                          {app.business_name}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                          <span>{app.applicant_name}</span>
                          <span>·</span>
                          <span className="font-mono text-[11px]">
                            {app.external_ref ?? shortUuid(app.id)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-mono text-ink-primary">{app.policy_profile_key}</p>
                        <p className="text-[11px] text-ink-muted">
                          {app.latest_submission
                            ? `Sub v${app.latest_submission.version_no}${
                                app.latest_submission.page_count
                                  ? ` · ${app.latest_submission.page_count}p`
                                  : ""
                              }`
                            : "No upload yet"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <ApplicationStatusBadge status={app.status} />
                      </td>
                      <td className="px-4 py-3">
                        <RiskTierBadge tier={app.current_analysis_run?.risk_tier} compact />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <p className="font-mono text-xs font-semibold tabular-nums text-ink-primary">
                          {formatINR(app.requested_amount)}
                        </p>
                        <p className="font-mono text-[11px] text-ink-muted">
                          {app.requested_tenure_months}m
                        </p>
                      </td>
                      <td
                        className="px-4 py-3 text-xs text-ink-secondary"
                        title={formatUtcTimestamp(app.created_at)}
                      >
                        {formatRelativeAge(app.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">{renderRowAction(app)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {items.length > 0 ? (
            <div className="flex items-center justify-between border-t border-border-subtle bg-canvas px-4 py-2.5 text-xs text-ink-secondary">
              <span>Showing {items.length} application(s)</span>
              {hasNextPage ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void fetchNextPage()}
                  disabled={isFetchingNextPage}
                >
                  {isFetchingNextPage ? "Loading more..." : "Load More"}
                </Button>
              ) : (
                <span className="text-ink-muted">End of list</span>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
