"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiClient, rawRequest } from "@/lib/api-client";
import type { LoanApplicationApiPayload } from "@/lib/schemas";
import {
  ApplicationStatus,
  FindingSource,
  ReviewerRole,
  Severity,
  SubmissionStatus,
  type ApplicationAuditResponse,
  type ApplicationAuditVerifyResponse,
  type ApplicationListResponse,
  type ApplicationView,
  type AuditChainVerifyResponse,
  type CreateReviewerPayload,
  type CreditMemoView,
  type DecisionAcceptedResponse,
  type DecisionSubmitPayload,
  type FindingView,
  type ManifestView,
  type MetricsResponse,
  type MetricView,
  type PageEvidenceView,
  type PolicyDetailView,
  type PolicyListItem,
  type ReadinessResponse,
  type ReviewerListResponse,
  type ReviewerView,
  type ReviewerWithApiKeyResponse,
  type ReviewPackageView,
  type SubmissionCompleteResponse,
  type SubmissionView,
  type TransactionListResponse,
  type TxnCategory,
  type TxnDirection,
} from "@/lib/types";

export interface ApplicationsListFilters {
  status?: ApplicationStatus | null;
  policyProfileKey?: string | null;
  minTier?: number | null;
  limit?: number;
}

export interface FindingsFilters {
  runId?: string | null;
  severity?: Severity | null;
  source?: FindingSource | null;
}

export interface TransactionsFilters {
  runId?: string | null;
  category?: TxnCategory | null;
  direction?: TxnDirection | null;
  from?: string | null;
  to?: string | null;
  limit?: number;
}

export interface FindingsResponse {
  findings?: FindingView[];
  items?: FindingView[];
}

export function isTransientApplicationStatus(status: ApplicationStatus | undefined): boolean {
  return status === ApplicationStatus.SUBMITTED || status === ApplicationStatus.PROCESSING;
}

export interface SessionState {
  authenticated: boolean;
  reviewer: ReviewerView | null;
}

export const queryKeys = {
  session: ["auth", "session"] as const,
  devMode: ["auth", "dev-mode"] as const,
  readiness: ["platform", "ready"] as const,
  quickSearch: (prefix: string) => ["applications", "quick-search", prefix] as const,
  policies: ["policies", "list"] as const,
  policyDetail: (key: string, version?: string | null) =>
    ["policies", "detail", key, version ?? "active"] as const,
  applicationsList: (filters: ApplicationsListFilters) =>
    ["applications", "list", filters] as const,
  applicationDetail: (id: string) => ["applications", "detail", id] as const,
  submissions: (applicationId: string) =>
    ["applications", "submissions", applicationId] as const,
  reviewPackage: (applicationId: string, runId?: string | null) =>
    ["applications", "review", applicationId, runId ?? "current"] as const,
  metrics: (applicationId: string, runId?: string | null) =>
    ["applications", "metrics", applicationId, runId ?? "current"] as const,
  manifest: (applicationId: string, runId?: string | null) =>
    ["applications", "manifest", applicationId, runId ?? "current"] as const,
  findings: (applicationId: string, filters: FindingsFilters = {}) =>
    [
      "applications",
      "findings",
      applicationId,
      filters.runId ?? "current",
      filters.severity ?? "ALL",
      filters.source ?? "ALL",
    ] as const,
  pageEvidence: (applicationId: string, pageNumber: number, runId?: string | null) =>
    ["applications", "page-evidence", applicationId, pageNumber, runId ?? "current"] as const,
  transactions: (applicationId: string, filters: TransactionsFilters = {}) =>
    [
      "applications",
      "transactions",
      applicationId,
      filters.runId ?? "current",
      filters.category ?? "ALL",
      filters.direction ?? "ALL",
      filters.from ?? "",
      filters.to ?? "",
      filters.limit ?? 50,
    ] as const,
  memo: (applicationId: string, runId?: string | null) =>
    ["applications", "memo", applicationId, runId ?? "current"] as const,
  auditApplication: (applicationId: string) =>
    ["applications", "audit", applicationId] as const,
  adminReviewersRoot: ["admin", "reviewers"] as const,
  adminReviewers: (limit = 50) => ["admin", "reviewers", { limit }] as const,
};

export function useSession() {
  return useQuery({
    queryKey: queryKeys.session,
    queryFn: () =>
      rawRequest<SessionState>("/api/auth/session", {
        method: "GET",
      }),
    staleTime: 60_000,
    retry: false,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (apiKey: string) =>
      rawRequest<{ reviewer: ReviewerView }>("/api/auth/login", {
        method: "POST",
        body: { api_key: apiKey },
      }),
    onSuccess: (data) => {
      queryClient.setQueryData<SessionState>(queryKeys.session, {
        authenticated: true,
        reviewer: data.reviewer,
      });
    },
  });
}

export function useDevMode() {
  return useQuery({
    queryKey: queryKeys.devMode,
    queryFn: () =>
      rawRequest<{ enabled: boolean }>("/api/auth/dev-mode", {
        method: "GET",
      }),
    staleTime: 60_000,
    retry: false,
  });
}

export function useDevLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (role: ReviewerRole) =>
      rawRequest<{ reviewer: ReviewerView }>("/api/auth/dev-login", {
        method: "POST",
        body: { role },
      }),
    onSuccess: (data) => {
      queryClient.setQueryData<SessionState>(queryKeys.session, {
        authenticated: true,
        reviewer: data.reviewer,
      });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      rawRequest<{ ok: boolean }>("/api/auth/logout", {
        method: "POST",
      }),
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData<SessionState>(queryKeys.session, {
        authenticated: false,
        reviewer: null,
      });
    },
  });
}

export function useReadiness() {
  return useQuery({
    queryKey: queryKeys.readiness,
    queryFn: async () => {
      const res = await fetch("/api/proxy-health", {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const json = (await res.json()) as ReadinessResponse;
      return json;
    },
    refetchInterval: 30_000,
    retry: false,
  });
}

export function useQuickSearchApplications(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.quickSearch("latest"),
    queryFn: () => apiClient<ApplicationListResponse>("applications?limit=25"),
    enabled,
    staleTime: 20_000,
  });
}

export function usePolicies(enabled = true) {
  return useQuery({
    queryKey: queryKeys.policies,
    queryFn: () => apiClient<{ items: PolicyListItem[] }>("policies"),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function usePolicyDetail(profileKey: string, version?: string | null) {
  const qs = version ? `?version=${encodeURIComponent(version)}` : "";
  return useQuery({
    queryKey: queryKeys.policyDetail(profileKey, version),
    queryFn: () => apiClient<PolicyDetailView>(`policies/${encodeURIComponent(profileKey)}${qs}`),
    enabled: Boolean(profileKey),
    staleTime: 5 * 60_000,
  });
}

function buildApplicationsListPath(filters: ApplicationsListFilters, cursor?: string): string {
  const params = new URLSearchParams();
  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.policyProfileKey) {
    params.set("policy_profile_key", filters.policyProfileKey);
  }
  if (filters.minTier) {
    params.set("min_tier", String(filters.minTier));
  }
  params.set("limit", String(filters.limit ?? 25));
  if (cursor) {
    params.set("cursor", cursor);
  }
  return `applications?${params.toString()}`;
}

export function useApplicationsInfinite(filters: ApplicationsListFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.applicationsList(filters),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      apiClient<ApplicationListResponse>(buildApplicationsListPath(filters, pageParam)),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    enabled,
    refetchInterval: (query) => {
      if (filters.status && isTransientApplicationStatus(filters.status)) {
        return 4000;
      }
      const hasTransient = query.state.data?.pages.some((page) =>
        page.items.some((app) => isTransientApplicationStatus(app.status)),
      );
      return hasTransient ? 4000 : false;
    },
  });
}

export function useApplication(
  applicationId: string,
  options: boolean | { enabled?: boolean; refetchIntervalMs?: number | false } = true,
) {
  const enabled = typeof options === "boolean" ? options : (options.enabled ?? true);
  const overrideInterval =
    typeof options === "object" ? options.refetchIntervalMs : undefined;

  return useQuery({
    queryKey: queryKeys.applicationDetail(applicationId),
    queryFn: () =>
      apiClient<ApplicationView>(`applications/${encodeURIComponent(applicationId)}`),
    enabled: Boolean(applicationId) && enabled,
    refetchInterval: (query) => {
      if (overrideInterval !== undefined) {
        return overrideInterval;
      }
      return isTransientApplicationStatus(query.state.data?.status) ? 4000 : false;
    },
  });
}

export function useRetryApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (applicationId: string) =>
      apiClient<{ status: string; application_id: string; submission_id: string }>(
        `applications/${encodeURIComponent(applicationId)}/retry`,
        { method: "POST" },
      ),
    onSuccess: (_data, applicationId) => {
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.applicationDetail(applicationId),
      });
    },
  });
}

export function useCreateApplication() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: LoanApplicationApiPayload) =>
      apiClient<ApplicationView>("applications", {
        method: "POST",
        body: payload,
      }),
    onSuccess: (created) => {
      queryClient.setQueryData(queryKeys.applicationDetail(created.id), created);
      void queryClient.invalidateQueries({ queryKey: ["applications", "list"] });
    },
  });
}

function appendRunIdParam(path: string, runId?: string | null): string {
  if (!runId) {
    return path;
  }
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}analysis_run_id=${encodeURIComponent(runId)}`;
}

export function useReviewPackage(
  applicationId: string,
  runId?: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.reviewPackage(applicationId, runId),
    queryFn: () =>
      apiClient<ReviewPackageView>(
        appendRunIdParam(`applications/${encodeURIComponent(applicationId)}/review`, runId),
      ),
    enabled: Boolean(applicationId) && enabled,
  });
}

export function useApplicationMetrics(
  applicationId: string,
  runId?: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.metrics(applicationId, runId),
    queryFn: async (): Promise<MetricView[]> => {
      const res = await apiClient<MetricsResponse | MetricView[]>(
        appendRunIdParam(`applications/${encodeURIComponent(applicationId)}/metrics`, runId),
      );
      if (Array.isArray(res)) {
        return res;
      }
      return res.metrics ?? res.items ?? [];
    },
    enabled: Boolean(applicationId) && enabled,
  });
}

export function useApplicationManifest(
  applicationId: string,
  runId?: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.manifest(applicationId, runId),
    queryFn: () =>
      apiClient<ManifestView>(
        appendRunIdParam(`applications/${encodeURIComponent(applicationId)}/manifest`, runId),
      ),
    enabled: Boolean(applicationId) && enabled,
  });
}

function buildFindingsPath(applicationId: string, filters: FindingsFilters): string {
  const params = new URLSearchParams();
  if (filters.runId) {
    params.set("analysis_run_id", filters.runId);
  }
  if (filters.severity) {
    params.set("severity", filters.severity);
  }
  if (filters.source) {
    params.set("source", filters.source);
  }
  const qs = params.toString();
  const base = `applications/${encodeURIComponent(applicationId)}/findings`;
  return qs ? `${base}?${qs}` : base;
}

export function useFindings(
  applicationId: string,
  options: FindingsFilters & { initialFindings?: FindingView[]; enabled?: boolean } = {},
) {
  const { runId, severity, source, initialFindings, enabled = true } = options;
  const isUnfiltered = !severity && !source;
  const filters: FindingsFilters = { runId, severity, source };

  return useQuery({
    queryKey: queryKeys.findings(applicationId, filters),
    queryFn: async (): Promise<FindingView[]> => {
      const res = await apiClient<FindingsResponse | FindingView[]>(
        buildFindingsPath(applicationId, filters),
      );
      if (Array.isArray(res)) {
        return res;
      }
      return res.findings ?? res.items ?? [];
    },
    initialData: isUnfiltered && initialFindings !== undefined ? initialFindings : undefined,
    staleTime: isUnfiltered && initialFindings !== undefined ? 30_000 : 0,
    enabled: Boolean(applicationId) && enabled,
  });
}

export function buildPageEvidenceQueryOptions(
  applicationId: string,
  pageNumber: number,
  runId?: string | null,
) {
  return {
    queryKey: queryKeys.pageEvidence(applicationId, pageNumber, runId),
    queryFn: () =>
      apiClient<PageEvidenceView>(
        appendRunIdParam(
          `applications/${encodeURIComponent(applicationId)}/pages/${pageNumber}`,
          runId,
        ),
      ),
    staleTime: Infinity,
    retry: false,
  } as const;
}

export function usePageEvidence(
  applicationId: string,
  pageNumber: number | null,
  options: { runId?: string | null; enabled?: boolean } = {},
) {
  const { runId, enabled = true } = options;
  const safePage = pageNumber !== null && pageNumber > 0 ? pageNumber : 0;
  return useQuery({
    ...buildPageEvidenceQueryOptions(applicationId, safePage, runId),
    enabled: Boolean(applicationId) && safePage > 0 && enabled,
  });
}

function buildTransactionsPath(
  applicationId: string,
  filters: TransactionsFilters,
  cursor?: string,
): string {
  const params = new URLSearchParams();
  if (filters.runId) {
    params.set("analysis_run_id", filters.runId);
  }
  if (filters.category) {
    params.set("category", filters.category);
  }
  if (filters.direction) {
    params.set("direction", filters.direction);
  }
  if (filters.from) {
    params.set("from", filters.from);
  }
  if (filters.to) {
    params.set("to", filters.to);
  }
  params.set("limit", String(filters.limit ?? 50));
  if (cursor) {
    params.set("cursor", cursor);
  }
  return `applications/${encodeURIComponent(applicationId)}/transactions?${params.toString()}`;
}

export function useTransactionsInfinite(
  applicationId: string,
  filters: TransactionsFilters = {},
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: queryKeys.transactions(applicationId, filters),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }): Promise<TransactionListResponse> => {
      const res = await apiClient<TransactionListResponse>(
        buildTransactionsPath(applicationId, filters, pageParam),
      );
      return {
        items: res.items ?? res.transactions ?? [],
        next_cursor: res.next_cursor ?? null,
      };
    },
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    enabled: Boolean(applicationId) && enabled,
  });
}

export function usePatchApplication(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<LoanApplicationApiPayload>) =>
      apiClient<ApplicationView>(`applications/${encodeURIComponent(applicationId)}`, {
        method: "PATCH",
        body: patch,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.applicationDetail(applicationId), updated);
      void queryClient.invalidateQueries({ queryKey: ["applications", "list"] });
    },
  });
}

export function isTransientSubmissionStatus(status: SubmissionStatus | undefined): boolean {
  return status === SubmissionStatus.RECEIVED || status === SubmissionStatus.PROCESSING;
}

export function useSubmissions(applicationId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.submissions(applicationId),
    queryFn: () =>
      apiClient<SubmissionView[]>(`applications/${encodeURIComponent(applicationId)}/submissions`),
    enabled: Boolean(applicationId) && enabled,
    refetchInterval: (query) => {
      const latest = query.state.data?.[0];
      return isTransientSubmissionStatus(latest?.status) ? 4000 : false;
    },
  });
}

export function useOpenSubmission(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (carryForwardFromSubmissionId?: string | null) =>
      apiClient<SubmissionView>(
        `applications/${encodeURIComponent(applicationId)}/submissions`,
        {
          method: "POST",
          body: carryForwardFromSubmissionId
            ? { carry_forward_from_submission_id: carryForwardFromSubmissionId }
            : {},
        },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.submissions(applicationId) });
    },
  });
}

export function useDeleteSubmissionFile(applicationId: string, submissionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) =>
      apiClient<void>(
        `applications/${encodeURIComponent(applicationId)}/submissions/${encodeURIComponent(submissionId)}/files/${encodeURIComponent(fileId)}`,
        { method: "DELETE" },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.submissions(applicationId) });
    },
  });
}

export function useCompleteSubmission(applicationId: string, submissionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiClient<SubmissionCompleteResponse>(
        `applications/${encodeURIComponent(applicationId)}/submissions/${encodeURIComponent(submissionId)}/complete`,
        { method: "POST" },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.submissions(applicationId) });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.applicationDetail(applicationId),
      });
      void queryClient.invalidateQueries({ queryKey: ["applications", "list"] });
    },
  });
}

export function useCreditMemo(
  applicationId: string,
  options: { runId?: string | null; enabled?: boolean } = {},
) {
  const { runId, enabled = true } = options;
  return useQuery({
    queryKey: queryKeys.memo(applicationId, runId),
    queryFn: () =>
      apiClient<CreditMemoView>(
        appendRunIdParam(`applications/${encodeURIComponent(applicationId)}/memo`, runId),
      ),
    enabled: Boolean(applicationId) && enabled,
  });
}

export function useSubmitDecision(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: DecisionSubmitPayload) =>
      apiClient<DecisionAcceptedResponse>(
        `applications/${encodeURIComponent(applicationId)}/decision`,
        {
          method: "POST",
          body: payload,
        },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.applicationDetail(applicationId),
      });
    },
  });
}

export function useApplicationAudit(applicationId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.auditApplication(applicationId),
    queryFn: () =>
      apiClient<ApplicationAuditResponse>(
        `applications/${encodeURIComponent(applicationId)}/audit`,
      ),
    enabled: Boolean(applicationId) && enabled,
  });
}

export function useApplicationAuditVerify(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiClient<ApplicationAuditVerifyResponse>(
        `applications/${encodeURIComponent(applicationId)}/audit/verify`,
      ),
    onSuccess: (data) => {
      queryClient.setQueryData<ApplicationAuditResponse>(
        queryKeys.auditApplication(applicationId),
        {
          application_id: data.application_id,
          events: data.events,
        },
      );
    },
  });
}

export function useGlobalAuditVerify() {
  return useMutation({
    mutationFn: ({ fromSeq, toSeq }: { fromSeq?: number | null; toSeq?: number | null } = {}) => {
      const params = new URLSearchParams();
      if (fromSeq && fromSeq >= 1) {
        params.set("from_seq", String(fromSeq));
      }
      if (toSeq && toSeq >= 1) {
        params.set("to_seq", String(toSeq));
      }
      const qs = params.toString();
      return apiClient<AuditChainVerifyResponse>(qs ? `audit/verify?${qs}` : "audit/verify");
    },
  });
}

export function useReviewersInfinite(limit = 50, enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.adminReviewers(limit),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      params.set("limit", String(limit));
      if (pageParam) {
        params.set("cursor", pageParam);
      }
      return apiClient<ReviewerListResponse>(`admin/reviewers?${params.toString()}`);
    },
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    enabled,
  });
}

export function useCreateReviewer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateReviewerPayload) =>
      apiClient<ReviewerWithApiKeyResponse>("admin/reviewers", {
        method: "POST",
        body: payload,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.adminReviewersRoot,
      });
    },
  });
}

export function useRotateReviewerKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reviewerId: string) =>
      apiClient<ReviewerWithApiKeyResponse>(
        `admin/reviewers/${encodeURIComponent(reviewerId)}/rotate-key`,
        { method: "POST" },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.adminReviewersRoot,
      });
    },
  });
}

export function useDeactivateReviewer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reviewerId: string) =>
      apiClient<ReviewerView>(
        `admin/reviewers/${encodeURIComponent(reviewerId)}/deactivate`,
        { method: "POST" },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.adminReviewersRoot,
      });
    },
  });
}
