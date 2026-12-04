"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileSearch,
  FileText,
  History,
  Info,
  Layers,
  LayoutDashboard,
  ListChecks,
  PanelRightOpen,
  ReceiptText,
  ShieldAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { ApplicationAuditPanel } from "@/components/audit/application-audit-panel";
import { AiReviewPanel } from "@/components/review/ai-review-panel";
import { BureauDscrCard } from "@/components/review/bureau-dscr-card";
import { CashflowChart } from "@/components/review/cashflow-chart";
import { CreditMemoViewer } from "@/components/review/credit-memo-viewer";
import { CrossDocPanel } from "@/components/review/cross-doc-panel";
import { DecisionDock } from "@/components/review/decision-dock";
import { DeclaredVsVerifiedStrip } from "@/components/review/declared-vs-verified-strip";
import { EvidenceDrawer } from "@/components/review/evidence-drawer";
import { FindingsPanel } from "@/components/review/findings-panel";
import { ManifestPanel } from "@/components/review/manifest-panel";
import { TierCard } from "@/components/review/tier-card";
import { TransactionLedger } from "@/components/review/transaction-ledger";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApplicationStatusBadge, RiskTierBadge } from "@/components/ui/status-pills";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { formatUtcTimestamp, shortChecksum, shortUuid } from "@/lib/format";
import {
  useApplication,
  useApplicationManifest,
  useApplicationMetrics,
  usePolicyDetail,
  useReviewPackage,
} from "@/lib/queries";
import {
  countCrossDocAndAiSignals,
  getManifestEntries,
  hasPhase23Signals,
  hasSystemDegradation,
} from "@/lib/review-utils";
import {
  AnalysisRunStatus,
  type AnalysisRunInfo,
  type ApplicationView,
  type FindingView,
  type ManifestView,
  type MetricView,
  type PolicyDetailView,
  type ReviewPackageView,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export type ReviewTabKey =
  | "overview"
  | "findings"
  | "transactions"
  | "cross-doc"
  | "manifest"
  | "memo"
  | "audit";

export type DockMode = "decision" | "page-viewer";

export interface CockpitSlotContext {
  applicationId: string;
  application: ApplicationView;
  review: ReviewPackageView;
  metrics: MetricView[];
  manifest?: ManifestView;
  policyDetail?: PolicyDetailView;
  selectedRunId: string | null;
  selectedPage: number | null;
  onSelectPage: (pageNumber: number, quote?: string | null) => void;
  onSelectTab: (tab: ReviewTabKey) => void;
}

export interface CockpitShellProps {
  applicationId: string;
  findingsSlot?: (ctx: CockpitSlotContext) => ReactNode;
  transactionsSlot?: (ctx: CockpitSlotContext) => ReactNode;
  memoSlot?: (ctx: CockpitSlotContext) => ReactNode;
  auditSlot?: (ctx: CockpitSlotContext) => ReactNode;
  decisionDockSlot?: (ctx: CockpitSlotContext) => ReactNode;
  pageViewerSlot?: (ctx: CockpitSlotContext) => ReactNode;
}

const VALID_TABS: readonly ReviewTabKey[] = [
  "overview",
  "findings",
  "transactions",
  "cross-doc",
  "manifest",
  "memo",
  "audit",
];

function parseTab(raw: string | null): ReviewTabKey {
  if (raw && (VALID_TABS as readonly string[]).includes(raw)) {
    return raw as ReviewTabKey;
  }
  return "overview";
}

function parsePositiveInt(raw: string | null): number | null {
  if (!raw) {
    return null;
  }
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function getRunOptions(review: ReviewPackageView | undefined): AnalysisRunInfo[] {
  if (!review) {
    return [];
  }
  const rec = review as unknown as Record<string, unknown>;
  const candidates = (rec.available_runs ?? rec.analysis_runs ?? rec.runs) as
    | AnalysisRunInfo[]
    | undefined;
  const list = Array.isArray(candidates) ? [...candidates] : [];
  if (review.analysis_run && !list.some((r) => r.id === review.analysis_run.id)) {
    list.unshift(review.analysis_run);
  }
  return list;
}

function getFindingList(review: ReviewPackageView | undefined): FindingView[] {
  if (!review) {
    return [];
  }
  return Array.isArray(review.findings) ? review.findings : [];
}

function getKeyMetricsMap(
  review: ReviewPackageView | undefined,
): Record<string, string | number | null> {
  if (!review) {
    return {};
  }
  return review.key_metrics ?? {};
}

export function CockpitShell({
  applicationId,
  findingsSlot,
  transactionsSlot,
  memoSlot,
  auditSlot,
  decisionDockSlot,
  pageViewerSlot,
}: CockpitShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const activeTab = parseTab(searchParams.get("tab"));
  const selectedRunId = searchParams.get("runId") ?? searchParams.get("analysis_run_id");
  const selectedPage = parsePositiveInt(searchParams.get("page"));

  const [dockMode, setDockMode] = useState<DockMode>(
    selectedPage ? "page-viewer" : "decision",
  );
  const prevSelectedPageRef = useRef<number | null>(selectedPage);
  useEffect(() => {
    if (selectedPage !== null && selectedPage !== prevSelectedPageRef.current) {
      setDockMode("page-viewer");
    }
    prevSelectedPageRef.current = selectedPage;
  }, [selectedPage]);
  const [highlightQuote, setHighlightQuote] = useState<string | null>(null);
  const [mobileDockOpen, setMobileDockOpen] = useState(false);
  const [visionOnly, setVisionOnly] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [promptsOpen, setPromptsOpen] = useState(false);
  const tabButtonRefs = useRef<Partial<Record<ReviewTabKey, HTMLButtonElement | null>>>({});

  const reviewQuery = useReviewPackage(applicationId, selectedRunId);
  const appQuery = useApplication(
    applicationId,
    !reviewQuery.isLoading && !reviewQuery.data?.application,
  );
  const metricsQuery = useApplicationMetrics(applicationId, selectedRunId);
  const manifestQuery = useApplicationManifest(
    applicationId,
    selectedRunId,
    activeTab === "manifest" || !reviewQuery.data?.manifest,
  );

  const review = reviewQuery.data;
  const application = review?.application ?? appQuery.data;
  const analysisRun = review?.analysis_run;
  const policyKey = analysisRun?.policy_profile_key ?? application?.policy_profile_key ?? "";
  const policyVersion = analysisRun?.policy_version;
  const policyQuery = usePolicyDetail(policyKey, policyVersion);

  const manifest = manifestQuery.data ?? review?.manifest;
  const metrics = metricsQuery.data ?? [];

  const findings = useMemo(() => getFindingList(review), [review]);
  const manifestEntries = useMemo(() => getManifestEntries(manifest), [manifest]);
  const runOptions = useMemo(() => getRunOptions(review), [review]);
  const keyMetrics = useMemo(() => getKeyMetricsMap(review), [review]);
  const isDegraded = useMemo(() => hasSystemDegradation(findings), [findings]);

  const updateUrlParams = useCallback(
    (patch: {
      tab?: ReviewTabKey;
      runId?: string | null;
      page?: number | null;
    }) => {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("analysis_run_id");

      if (patch.tab !== undefined) {
        if (patch.tab === "overview") {
          next.delete("tab");
        } else {
          next.set("tab", patch.tab);
        }
      }
      if (patch.runId !== undefined) {
        if (patch.runId) {
          next.set("runId", patch.runId);
        } else {
          next.delete("runId");
        }
      }
      if (patch.page !== undefined) {
        if (patch.page && patch.page > 0) {
          next.set("page", String(patch.page));
        } else {
          next.delete("page");
        }
      }

      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const handleSelectTab = useCallback(
    (tab: ReviewTabKey) => {
      if (tab !== "manifest") {
        setVisionOnly(false);
      }
      updateUrlParams({ tab });
    },
    [updateUrlParams],
  );

  const handleSelectPage = useCallback(
    (pageNumber: number, quote?: string | null) => {
      setHighlightQuote(quote ?? null);
      updateUrlParams({ page: pageNumber });
      setDockMode("page-viewer");
      setMobileDockOpen(true);
    },
    [updateUrlParams],
  );

  const handleStepPage = useCallback(
    (pageNumber: number) => {
      setHighlightQuote(null);
      updateUrlParams({ page: pageNumber });
    },
    [updateUrlParams],
  );

  const handleClearPage = useCallback(() => {
    setHighlightQuote(null);
    updateUrlParams({ page: null });
  }, [updateUrlParams]);

  const handleReloadLatestReview = useCallback(() => {
    updateUrlParams({ runId: null });
    void queryClient.invalidateQueries({ queryKey: ["applications"] });
    void queryClient.invalidateQueries({ queryKey: ["applications", "review", applicationId] });
    void queryClient.invalidateQueries({ queryKey: ["applications", "manifest", applicationId] });
    void queryClient.invalidateQueries({ queryKey: ["applications", "metrics", applicationId] });
    void queryClient.invalidateQueries({ queryKey: ["applications", "findings", applicationId] });
    void queryClient.invalidateQueries({ queryKey: ["applications", "memo", applicationId] });
  }, [applicationId, queryClient, updateUrlParams]);

  const handleInspectVisionPages = useCallback(() => {
    setVisionOnly(true);
    updateUrlParams({ tab: "manifest" });
  }, [updateUrlParams]);

  const handleSelectRun = useCallback(
    (nextRunId: string) => {
      const currentRunId = application?.current_analysis_run?.id;
      updateUrlParams({
        runId: nextRunId && nextRunId !== currentRunId ? nextRunId : null,
      });
    },
    [application?.current_analysis_run?.id, updateUrlParams],
  );

  const handleCopyExternalRef = useCallback(() => {
    const val = application?.external_ref ?? application?.id;
    if (!val) {
      return;
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(val);
    }
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 1800);
  }, [application?.external_ref, application?.id]);

  if (reviewQuery.isLoading && !review) {
    return (
      <div className="space-y-4">
        <div className="h-14 animate-pulse rounded-lg border border-border-subtle bg-surface" />
        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_320px]">
          <div className="h-96 animate-pulse rounded-lg border border-border-subtle bg-surface" />
          <div className="h-96 animate-pulse rounded-lg border border-border-subtle bg-surface" />
          <div className="h-96 animate-pulse rounded-lg border border-border-subtle bg-surface" />
        </div>
      </div>
    );
  }

  if (reviewQuery.isError || !review || !application) {
    const msg =
      reviewQuery.error instanceof ApiError
        ? formatApiErrorMessage(reviewQuery.error)
        : "Unable to load review package for this application.";
    return (
      <Card className="mx-auto max-w-2xl border-red-200 bg-red-50/40">
        <CardContent className="space-y-3 p-6">
          <div className="flex items-center gap-2 text-red-900">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-base font-semibold">Review Package Unavailable</h2>
          </div>
          <p className="text-sm text-ink-secondary">{msg}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void reviewQuery.refetch()}>
              Retry
            </Button>
            <Link href="/queue">
              <Button variant="ghost" size="sm">
                ← Back to Queue
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const currentRunId = application.current_analysis_run?.id;
  const isSupersededRun =
    analysisRun?.status === AnalysisRunStatus.SUPERSEDED ||
    (Boolean(selectedRunId) && Boolean(currentRunId) && selectedRunId !== currentRunId);

  const transactionCount =
    (review as unknown as { transaction_count?: number }).transaction_count ??
    (review as unknown as { transactions?: unknown[] }).transactions?.length ??
    0;

  const submissionInfo = application.latest_submission;
  const submissionVersion = submissionInfo?.version_no ?? "—";
  const submissionChecksum = (submissionInfo as { set_checksum?: string | null } | undefined)
    ?.set_checksum;
  const llmProvider = (analysisRun as unknown as { llm_provider?: string | null } | undefined)
    ?.llm_provider;
  const llmModel = (analysisRun as unknown as { llm_model?: string | null } | undefined)
    ?.llm_model;
  const promptVersions = (
    analysisRun as unknown as { prompt_versions?: Record<string, string> | null } | undefined
  )?.prompt_versions;
  const runCompletedAt = (analysisRun as unknown as { completed_at?: string | null } | undefined)
    ?.completed_at;

  const slotContext: CockpitSlotContext = {
    applicationId,
    application,
    review,
    metrics,
    manifest,
    policyDetail: policyQuery.data,
    selectedRunId: analysisRun?.id ?? selectedRunId ?? null,
    selectedPage,
    onSelectPage: handleSelectPage,
    onSelectTab: handleSelectTab,
  };

  const navItems: Array<{
    key: ReviewTabKey;
    label: string;
    count?: number;
    icon: typeof LayoutDashboard;
  }> = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "findings", label: "Findings", count: findings.length, icon: ListChecks },
    { key: "transactions", label: "Transactions", count: transactionCount, icon: ReceiptText },
    {
      key: "cross-doc",
      label: "Cross-Doc & AI",
      count: countCrossDocAndAiSignals(findings) || undefined,
      icon: Layers,
    },
    { key: "manifest", label: "Manifest", count: manifestEntries.length, icon: FileSearch },
    { key: "memo", label: "Credit Memo", icon: FileText },
    { key: "audit", label: "Audit", icon: History },
  ];

  const showCrossDocTeaser = hasPhase23Signals(keyMetrics, metrics, findings);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % navItems.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + navItems.length) % navItems.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = navItems.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const nextItem = navItems[nextIndex];
    if (nextItem) {
      handleSelectTab(nextItem.key);
      tabButtonRefs.current[nextItem.key]?.focus();
    }
  }

  const renderDockContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2.5">
        <div className="flex rounded-md bg-slate-100 p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setDockMode("decision")}
            className={cn(
              "rounded px-2.5 py-1 transition-colors",
              dockMode === "decision"
                ? "bg-surface text-ink-primary shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            Decision
          </button>
          <button
            type="button"
            onClick={() => setDockMode("page-viewer")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2.5 py-1 transition-colors",
              dockMode === "page-viewer"
                ? "bg-surface text-ink-primary shadow-sm"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            <span>Page Viewer</span>
            {selectedPage ? (
              <span className="font-mono text-[10px] text-blue-700">p.{selectedPage}</span>
            ) : null}
          </button>
        </div>
        {mobileDockOpen ? (
          <button
            type="button"
            onClick={() => setMobileDockOpen(false)}
            className="rounded p-1 text-ink-secondary hover:bg-slate-100 xl:hidden"
            aria-label="Close dock panel"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className={dockMode === "decision" ? "block" : "hidden"}>
          {decisionDockSlot ? (
            decisionDockSlot(slotContext)
          ) : (
            <DecisionDock
              applicationId={applicationId}
              application={application}
              review={review}
              policyDetail={policyQuery.data}
              isSupersededRun={isSupersededRun}
              onSwitchToCurrentRun={() => updateUrlParams({ runId: null })}
              onReloadLatestReview={handleReloadLatestReview}
            />
          )}
        </div>
        {dockMode === "page-viewer" ? (
          pageViewerSlot ? (
            pageViewerSlot(slotContext)
          ) : (
            <EvidenceDrawer
              applicationId={applicationId}
              pageNumber={selectedPage}
              analysisRunId={analysisRun?.id ?? selectedRunId ?? null}
              highlightQuote={highlightQuote}
              totalPages={
                application.latest_submission?.page_count ??
                (manifestEntries.reduce((max, doc) => Math.max(max, doc.page_end), 0) || null)
              }
              onStepPage={handleStepPage}
              onClearPage={handleClearPage}
            />
          )
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Top Case Bar */}
      <div className="no-print rounded-lg border border-border-subtle bg-surface px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/queue"
              className="inline-flex items-center gap-1 rounded border border-border-subtle bg-slate-50 px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-slate-100 hover:text-ink-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Queue</span>
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold text-ink-primary">
                  {application.business_name}
                </h1>
                <button
                  type="button"
                  onClick={handleCopyExternalRef}
                  className="inline-flex items-center gap-1 rounded border border-border-subtle bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-ink-secondary hover:text-ink-primary"
                  title="Copy case reference"
                >
                  <span>{application.external_ref ?? shortUuid(application.id)}</span>
                  {copiedRef ? (
                    <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="text-xs text-ink-secondary">
                Applicant: <span className="font-medium text-ink-primary">{application.applicant_name}</span>
                {" · "}
                <Link
                  href={`/applications/${encodeURIComponent(application.id)}`}
                  className="text-blue-700 hover:underline"
                >
                  Case Overview
                </Link>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <RiskTierBadge tier={review.risk_tier ?? application.current_analysis_run?.risk_tier ?? null} compact />
            <ApplicationStatusBadge status={application.status} />
            <Button
              variant="outline"
              size="sm"
              className="xl:hidden"
              onClick={() => setMobileDockOpen(true)}
            >
              <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{dockMode === "page-viewer" ? "Page Viewer" : "Decision Dock"}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* System Degradation Ribbon (R-12) */}
      {isDegraded ? (
        <div
          role="status"
          className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              <strong className="font-semibold">System Degradation Indicator:</strong> One or more
              extraction or AI stages emitted <span className="font-mono">FND_SYS_*</span> warnings
              and constrained the risk tier floor.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleSelectTab("findings")}
            className="font-medium text-amber-900 underline hover:text-amber-950"
          >
            Inspect findings →
          </button>
        </div>
      ) : null}

      {/* Superseded Historic Run Banner */}
      {isSupersededRun ? (
        <div
          role="alert"
          className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950"
        >
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              Viewing Superseded Analysis Run ({shortUuid(analysisRun?.id ?? selectedRunId)}) — Switch
              to Current Run to decide.
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => updateUrlParams({ runId: null })}
          >
            Switch to Current Run
          </Button>
        </div>
      ) : null}

      {/* 3-Pane Cockpit */}
      <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[230px_minmax(0,1fr)_330px] print:block">
        {/* Left Provenance Rail */}
        <aside className="no-print space-y-4">
          <Card>
            <CardContent className="p-2">
              <nav aria-label="Review cockpit sections" className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleSelectTab(item.key)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs font-medium transition-colors",
                        active
                          ? "bg-blue-50 text-blue-800"
                          : "text-ink-secondary hover:bg-slate-50 hover:text-ink-primary",
                      )}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{item.label}</span>
                      </span>
                      {item.count !== undefined ? (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                            active
                              ? "bg-blue-100 text-blue-900"
                              : "bg-slate-100 text-ink-secondary",
                          )}
                        >
                          {item.count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </CardContent>
          </Card>

          {/* Analysis Run Selector */}
          {runOptions.length > 0 ? (
            <Card>
              <CardHeader className="px-3.5 py-2.5">
                <CardTitle className="text-xs uppercase tracking-wide text-ink-secondary">
                  Analysis Run
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 px-3.5 py-3 text-xs">
                <label className="sr-only" htmlFor="cockpit-run-selector">
                  Select analysis run
                </label>
                <select
                  id="cockpit-run-selector"
                  value={analysisRun?.id ?? selectedRunId ?? ""}
                  onChange={(e) => handleSelectRun(e.target.value)}
                  className="w-full rounded-md border border-border-subtle bg-surface px-2 py-1.5 font-mono text-xs text-ink-primary"
                >
                  {runOptions.map((run) => {
                    const tierLabel =
                      run.id === analysisRun?.id && review.risk_tier
                        ? ` · T${review.risk_tier}`
                        : "";
                    return (
                      <option key={run.id} value={run.id}>
                        {shortUuid(run.id)} · {run.status}
                        {tierLabel}
                      </option>
                    );
                  })}
                </select>
                {runCompletedAt ? (
                  <p className="text-[11px] text-ink-muted">
                    Completed: {formatUtcTimestamp(runCompletedAt)}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {/* Provenance Stamp Card */}
          <Card>
            <CardHeader className="px-3.5 py-2.5">
              <CardTitle className="text-xs uppercase tracking-wide text-ink-secondary">
                Provenance Stamp
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 px-3.5 py-3 text-xs">
              <div>
                <p className="text-[11px] text-ink-muted">Submission</p>
                <p className="font-mono text-ink-primary">
                  v{submissionVersion}
                  {submissionChecksum ? ` · ${shortChecksum(submissionChecksum)}` : ""}
                </p>
              </div>
              {policyKey ? (
                <div>
                  <p className="text-[11px] text-ink-muted">Policy Snapshot</p>
                  <Link
                    href={
                      policyVersion
                        ? `/policies/${encodeURIComponent(policyKey)}?version=${encodeURIComponent(policyVersion)}`
                        : `/policies/${encodeURIComponent(policyKey)}`
                    }
                    className="inline-flex items-center gap-1 font-mono text-blue-700 hover:underline"
                  >
                    <span>
                      {policyKey}
                      {policyVersion ? ` v${policyVersion}` : ""}
                    </span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              ) : null}
              {llmProvider || llmModel ? (
                <div>
                  <p className="text-[11px] text-ink-muted">Model Runtime</p>
                  <p className="font-mono text-ink-primary">
                    {[llmProvider, llmModel].filter(Boolean).join(" / ")}
                  </p>
                </div>
              ) : null}
              {promptVersions && Object.keys(promptVersions).length > 0 ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setPromptsOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
                  >
                    <Info className="h-3 w-3" aria-hidden="true" />
                    <span>{promptsOpen ? "Hide prompt versions" : "Prompt versions"}</span>
                  </button>
                  {promptsOpen ? (
                    <ul className="mt-1 space-y-0.5 rounded bg-slate-50 p-2 font-mono text-[10px] text-ink-secondary">
                      {Object.entries(promptVersions).map(([k, v]) => (
                        <li key={k}>
                          {k}: {v}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </aside>

        {/* Center Stage */}
        <section className="min-w-0 space-y-4">
          {/* Tab Bar */}
          <div
            role="tablist"
            aria-label="Review cockpit workspace tabs"
            className="no-print flex flex-wrap gap-1 rounded-lg border border-border-subtle bg-surface p-1.5"
          >
            {navItems.map((item, idx) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  id={`cockpit-tab-${item.key}`}
                  ref={(el) => {
                    tabButtonRefs.current[item.key] = el;
                  }}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  aria-controls={`cockpit-tabpanel-${item.key}`}
                  tabIndex={active ? 0 : -1}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  onClick={() => handleSelectTab(item.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-blue-700 text-white"
                      : "text-ink-secondary hover:bg-slate-100 hover:text-ink-primary",
                  )}
                >
                  <span>{item.label}</span>
                  {item.count !== undefined ? (
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.2 font-mono text-[10px]",
                        active ? "bg-blue-800 text-white" : "bg-slate-100 text-ink-secondary",
                      )}
                    >
                      {item.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div
            id={`cockpit-tabpanel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`cockpit-tab-${activeTab}`}
            tabIndex={0}
            className="focus:outline-none"
          >
            {activeTab === "overview" ? (
              <div className="space-y-4">
                <DeclaredVsVerifiedStrip
                  application={application}
                  keyMetrics={keyMetrics}
                  manifest={manifest ?? review.manifest}
                  policyDetail={policyQuery.data}
                  onInspectVisionPages={handleInspectVisionPages}
                />
                <CashflowChart
                  metrics={metrics}
                  isLoading={metricsQuery.isLoading && metrics.length === 0}
                />
                <TierCard
                  riskTier={review.risk_tier}
                  tierReasons={review.tier_reasons}
                  analysisRun={analysisRun}
                  policyDetail={policyQuery.data}
                  keyMetrics={keyMetrics}
                  onSelectFindings={() => handleSelectTab("findings")}
                  extensionSlot={
                    showCrossDocTeaser ? (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs">
                        <span className="text-ink-secondary">
                          Cross-document reconciliation, Bureau/DSCR checks, or AI quotes are ready.
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectTab("cross-doc")}
                          className="font-medium text-blue-700 hover:underline"
                        >
                          Inspect Cross-Doc &amp; AI →
                        </button>
                      </div>
                    ) : undefined
                  }
                />
              </div>
            ) : null}

            {activeTab === "cross-doc" ? (
              <div className="space-y-4">
                <CrossDocPanel
                  keyMetrics={keyMetrics}
                  metrics={metrics}
                  findings={findings}
                  policyDetail={policyQuery.data}
                  activePage={selectedPage}
                  onSelectPage={handleSelectPage}
                  onSelectManifest={() => handleSelectTab("manifest")}
                />
                <BureauDscrCard
                  keyMetrics={keyMetrics}
                  metrics={metrics}
                  findings={findings}
                  policyDetail={policyQuery.data}
                  activePage={selectedPage}
                  onSelectPage={handleSelectPage}
                  onSelectManifest={() => handleSelectTab("manifest")}
                />
                <AiReviewPanel
                  findings={findings}
                  analysisRun={analysisRun}
                  activePage={selectedPage}
                  onSelectPage={handleSelectPage}
                  onSelectManifest={() => handleSelectTab("manifest")}
                />
              </div>
            ) : null}

          {activeTab === "findings" ? (
            findingsSlot ? (
              findingsSlot(slotContext)
            ) : (
              <FindingsPanel
                applicationId={applicationId}
                analysisRunId={analysisRun?.id ?? selectedRunId ?? null}
                initialFindings={findings}
                activePage={selectedPage}
                onSelectPage={handleSelectPage}
                onSelectManifest={() => handleSelectTab("manifest")}
              />
            )
          ) : null}

          {activeTab === "transactions" ? (
            transactionsSlot ? (
              transactionsSlot(slotContext)
            ) : (
              <TransactionLedger
                applicationId={applicationId}
                analysisRunId={analysisRun?.id ?? selectedRunId ?? null}
                activePage={selectedPage}
                onSelectPage={(pageNo) => handleSelectPage(pageNo)}
                onSelectManifest={() => handleSelectTab("manifest")}
              />
            )
          ) : null}

          {activeTab === "manifest" ? (
            <ManifestPanel
              manifest={manifest}
              policyDetail={policyQuery.data}
              visionOnly={visionOnly}
              onToggleVisionOnly={setVisionOnly}
              onSelectPage={handleSelectPage}
              isLoading={manifestQuery.isLoading && !manifest}
            />
          ) : null}

          {activeTab === "memo" ? (
            memoSlot ? (
              memoSlot(slotContext)
            ) : (
              <CreditMemoViewer
                applicationId={applicationId}
                application={application}
                analysisRunId={analysisRun?.id ?? selectedRunId ?? null}
                fallbackDraftMarkdown={review.memo_draft_markdown}
              />
            )
          ) : null}

          {activeTab === "audit" ? (
            auditSlot ? (
              auditSlot(slotContext)
            ) : (
              <ApplicationAuditPanel applicationId={application.id} />
            )
          ) : null}
          </div>
        </section>

        {/* Right Sticky Dock (single instance across desktop & mobile slide-over) */}
        {mobileDockOpen ? (
          <div
            aria-hidden="true"
            onClick={() => setMobileDockOpen(false)}
            className="no-print fixed inset-0 z-40 bg-slate-900/40 xl:hidden"
          />
        ) : null}
        <aside
          aria-label={mobileDockOpen ? "Review dock drawer" : "Review dock"}
          className={cn(
            "no-print",
            mobileDockOpen
              ? "fixed inset-y-0 right-0 z-50 block w-full max-w-md bg-surface shadow-xl"
              : "hidden",
            "xl:static xl:z-auto xl:block xl:w-auto xl:max-w-none xl:bg-transparent xl:shadow-none",
          )}
        >
          <Card className="h-full overflow-hidden xl:sticky xl:top-4 xl:h-auto xl:max-h-[calc(100vh-2rem)]">
            {renderDockContent()}
          </Card>
        </aside>
      </div>
    </div>
  );
}
