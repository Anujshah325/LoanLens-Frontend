import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { useSyncExternalStore, type ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import ApplicationReviewPage from "@/app/(workbench)/applications/[id]/review/page";
import { CockpitShell } from "@/components/review/cockpit-shell";
import {
  AnalysisRunStatus,
  ApplicationStatus,
  ClassificationMethod,
  DocumentType,
  ExtractionStatus,
  FindingCategory,
  FindingSource,
  MetricUnit,
  ReviewerRole,
  Severity,
  SubmissionStatus,
  TextMethod,
  type ApplicationView,
  type ManifestView,
  type MetricView,
  type PageEvidenceView,
  type PolicyDetailView,
  type ReviewPackageView,
  type ReviewerView,
} from "@/lib/types";

const navListeners = new Set<() => void>();
let mockPathname = "/applications/app-1/review";
let mockSearch = "";

function emitNavChange() {
  for (const listener of navListeners) {
    listener();
  }
}

function setMockNavigationUrl(url: string) {
  const [path, qs = ""] = url.split("?");
  if (path) {
    mockPathname = path;
  }
  mockSearch = qs;
  emitNavChange();
}

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: (url: string) => setMockNavigationUrl(url),
    replace: (url: string) => setMockNavigationUrl(url),
    prefetch: () => undefined,
  }),
  usePathname: () =>
    useSyncExternalStore(
      (cb) => {
        navListeners.add(cb);
        return () => navListeners.delete(cb);
      },
      () => mockPathname,
      () => mockPathname,
    ),
  useSearchParams: () => {
    const search = useSyncExternalStore(
      (cb) => {
        navListeners.add(cb);
        return () => navListeners.delete(cb);
      },
      () => mockSearch,
      () => mockSearch,
    );
    return new URLSearchParams(search);
  },
}));

const POLICY_DETAIL: PolicyDetailView = {
  profile_key: "working_capital_small",
  version: "1.0.0",
  is_active: true,
  content_hash: "abcdef1234567890",
  loaded_at: "2026-12-01T00:00:00Z",
  content: {
    profile_key: "working_capital_small",
    version: "1.0.0",
    name: "Working Capital Small",
    description: "Small business working capital underwriting",
    currency: "INR",
    ticket_size: { min: "200000.00", max: "5000000.00" },
    tenure_months: { min: 6, max: 36 },
    default_interest_rate_annual: "0.16",
    required_documents: [
      { type: DocumentType.BANK_STATEMENT, severity_if_missing: Severity.CRITICAL },
      { type: DocumentType.GST_RETURN, severity_if_missing: Severity.HIGH },
    ],
    extraction: {},
    metrics: {},
    tolerances: { revenue_variance_pct: "0.20" },
    limits: { foir_max: "0.50" },
    severity_overrides: {},
    ai_findings: {},
    tier_rules: [],
    review: {
      comments_required_from_tier: 3,
      sla_hours_by_tier: { "1": 24, "2": 24, "3": 12, "4": 4 },
    },
  },
};

function makeApplication(overrides: Partial<ApplicationView> = {}): ApplicationView {
  return {
    id: "app-1",
    external_ref: "LOS-2026-0042",
    policy_profile_key: "working_capital_small",
    status: ApplicationStatus.IN_REVIEW,
    business_name: "Kaveri Precision Castings",
    applicant_name: "Meena Sharma",
    declared_pan: "ABCDE1234F",
    declared_gstin: "29ABCDE1234F1Z2",
    requested_amount: "1500000.00",
    requested_tenure_months: 24,
    requested_interest_rate_annual: "0.16",
    declared_monthly_revenue: "800000.00",
    declared_annual_turnover: "9600000.00",
    declared_existing_emi_total: "35000.00",
    loan_purpose: "Inventory expansion",
    created_by: "intake-user-1",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-02T10:00:00Z",
    submitted_at: "2026-12-01T12:00:00Z",
    decided_at: null,
    latest_submission: {
      id: "sub-1",
      version_no: 2,
      status: SubmissionStatus.PROCESSED,
      page_count: 22,
    },
    current_analysis_run: {
      id: "run-current-1",
      status: AnalysisRunStatus.AWAITING_DECISION,
      risk_tier: 1,
    },
    decision: null,
    ...overrides,
  };
}

const CLEAN_DOCS = [
  {
    document_id: "doc-bank-1",
    file_id: "file-bank-1",
    source_filename: "hdfc_6m.pdf",
    doc_type: DocumentType.BANK_STATEMENT,
    page_start: 1,
    page_end: 18,
    text_method: TextMethod.PDF_TEXT,
    extraction_status: ExtractionStatus.EXTRACTED,
    confidence: "0.97",
  },
  {
    document_id: "doc-gst-1",
    file_id: "file-gst-1",
    source_filename: "gstr3b_scan.pdf",
    doc_type: DocumentType.GST_RETURN,
    page_start: 19,
    page_end: 20,
    text_method: TextMethod.LLM_VISION,
    extraction_status: ExtractionStatus.EXTRACTED,
    confidence: "0.91",
  },
];

const CLEAN_MANIFEST: ManifestView = {
  entries: CLEAN_DOCS,
  documents: CLEAN_DOCS,
  unknown_page_numbers: [],
  image_only_page_numbers: [19, 20],
  missing_required_documents: [],
  duplicate_files: [],
};

const CLEAN_REVIEW: ReviewPackageView = {
  application: makeApplication(),
  analysis_run: {
    id: "run-current-1",
    status: AnalysisRunStatus.AWAITING_DECISION,
    policy_profile_key: "working_capital_small",
    policy_version: "1.0.0",
    llm_provider: "google",
    llm_model: "gemini-2.5-flash",
    prompt_versions: { classifier: "v1.2" },
  },
  risk_tier: 1,
  tier_reasons: [],
  comments_required: false,
  manifest: CLEAN_MANIFEST,
  key_metrics: {
    verified_monthly_revenue: "840000.00",
    detected_emi_total: "35000.00",
    proposed_emi: "73400.00",
    foir_ratio: "0.412",
    bounce_count: "0",
    negative_balance_days: "0",
    cash_deposit_ratio: "0.06",
  },
  findings: [],
  memo_draft_markdown: "# Credit Memo",
};

const DEGRADED_DOCS = [
  {
    document_id: "doc-bank-4",
    file_id: "file-bank-1",
    source_filename: "axis_statement.pdf",
    doc_type: DocumentType.BANK_STATEMENT,
    page_start: 1,
    page_end: 18,
    text_method: TextMethod.MIXED,
    extraction_status: ExtractionStatus.PARTIAL,
    confidence: "0.78",
  },
  {
    document_id: "doc-dup-4",
    file_id: "file-dup-1",
    source_filename: "axis_statement_copy.pdf",
    doc_type: DocumentType.BANK_STATEMENT,
    page_start: 19,
    page_end: 24,
    text_method: TextMethod.PDF_TEXT,
    extraction_status: ExtractionStatus.SKIPPED,
    confidence: "0.99",
  },
  {
    document_id: "doc-mismatch-4",
    file_id: "file-mismatch-1",
    source_filename: "declared_itr_actually_invoice.pdf",
    doc_type: DocumentType.OTHER,
    declared_doc_type: DocumentType.ITR,
    type_verified: false,
    mismatch: "WHOLE_FILE" as const,
    page_start: 25,
    page_end: 26,
    text_method: TextMethod.LLM_VISION,
    extraction_status: ExtractionStatus.EXTRACTED,
    confidence: "0.86",
  },
];

const DEGRADED_MANIFEST: ManifestView = {
  entries: DEGRADED_DOCS,
  documents: DEGRADED_DOCS,
  unknown_page_numbers: [27],
  image_only_page_numbers: [25, 26],
  missing_required_documents: [DocumentType.GST_RETURN],
  duplicate_files: [
    { file_id: "file-dup-1", original_filename: "axis_statement_copy.pdf" },
  ],
};

const DEGRADED_REVIEW: ReviewPackageView = {
  application: makeApplication({
    id: "app-4",
    external_ref: "LOS-2026-0099",
    business_name: "Deccan Foundry Works",
    current_analysis_run: {
      id: "run-current-4",
      status: AnalysisRunStatus.AWAITING_DECISION,
      risk_tier: 4,
    },
  }),
  analysis_run: {
    id: "run-current-4",
    status: AnalysisRunStatus.AWAITING_DECISION,
    policy_profile_key: "working_capital_small",
    policy_version: "1.0.0",
    llm_provider: "google",
    llm_model: "gemini-2.5-flash",
    prompt_versions: { classifier: "v1.2" },
  },
  risk_tier: 4,
  tier_reasons: [
    {
      source: "SYSTEM",
      ref: "FND_SYS_CLASSIFIER_DEGRADED",
      tier: 4,
    },
  ],
  comments_required: true,
  manifest: DEGRADED_MANIFEST,
  key_metrics: {
    verified_monthly_revenue: "0.00",
    detected_emi_total: "90000.00",
    proposed_emi: "73400.00",
    foir_ratio: null,
    bounce_count: "4",
    negative_balance_days: "3",
    cash_deposit_ratio: "0.34",
  },
  findings: [
    {
      id: "finding-sys-1",
      analysis_run_id: "run-current-4",
      code: "FND_SYS_CLASSIFIER_DEGRADED",
      source: FindingSource.SYSTEM,
      category: FindingCategory.SYSTEM,
      severity: Severity.HIGH,
      title: "Classifier Degraded",
      description: "LLM timeout across 2 batches",
      citations: [],
      values: {},
      policy_rule_id: null,
      confidence: null,
      created_at: "2026-12-02T10:00:00Z",
    },
  ],
  memo_draft_markdown: "",
};

const CLEAN_METRICS: MetricView[] = [
  {
    metric_key: "monthly_operating_credits",
    value: "810000.00",
    unit: MetricUnit.INR,
    period: "2026-08",
    details: {},
  },
  {
    metric_key: "monthly_non_operating_credits",
    value: "40000.00",
    unit: MetricUnit.INR,
    period: "2026-08",
    details: {},
  },
  {
    metric_key: "monthly_operating_credits",
    value: "860000.00",
    unit: MetricUnit.INR,
    period: "2026-09",
    details: {},
  },
];

let activeRole: ReviewerRole = ReviewerRole.UNDERWRITER;
let activeReviewMode: "clean" | "degraded" = "clean";
let returnEmptyMetrics = false;
const capturedMetricQueries: string[] = [];

const server = setupServer(
  http.get("/api/auth/session", () => {
    const reviewer: ReviewerView = {
      id: "underwriter-1",
      display_name: "Priya Underwriter",
      email: "priya@lender.test",
      role: activeRole,
      is_active: true,
      created_at: "2026-12-01T00:00:00Z",
      last_used_at: null,
      deactivated_at: null,
    };
    return HttpResponse.json({ authenticated: true, reviewer });
  }),
  http.get("/api/proxy/policies/:key", () => HttpResponse.json(POLICY_DETAIL)),
  http.get("/api/proxy/applications/:id", ({ params }) =>
    HttpResponse.json(
      params.id === "app-4" ? DEGRADED_REVIEW.application : CLEAN_REVIEW.application,
    ),
  ),
  http.get("/api/proxy/applications/:id/review", ({ params, request }) => {
    const url = new URL(request.url);
    const runId = url.searchParams.get("analysis_run_id");
    const base = activeReviewMode === "degraded" || params.id === "app-4" ? DEGRADED_REVIEW : CLEAN_REVIEW;

    if (runId === "run-old-0") {
      return HttpResponse.json({
        ...base,
        analysis_run: {
          ...base.analysis_run,
          id: "run-old-0",
          status: AnalysisRunStatus.SUPERSEDED,
        },
        risk_tier: 2,
      });
    }

    return HttpResponse.json({
      ...base,
      available_runs: [
        base.analysis_run,
        {
          id: "run-old-0",
          status: AnalysisRunStatus.SUPERSEDED,
          policy_profile_key: "working_capital_small",
          policy_version: "1.0.0",
        },
      ],
    });
  }),
  http.get("/api/proxy/applications/:id/metrics", ({ request }) => {
    const url = new URL(request.url);
    capturedMetricQueries.push(url.search);
    return HttpResponse.json({
      metrics: returnEmptyMetrics ? [] : CLEAN_METRICS,
    });
  }),
  http.get("/api/proxy/applications/:id/manifest", ({ params }) => {
    const base = activeReviewMode === "degraded" || params.id === "app-4" ? DEGRADED_MANIFEST : CLEAN_MANIFEST;
    return HttpResponse.json(base);
  }),
  http.get("/api/proxy/applications/:id/pages/:page", ({ params }) => {
    const pageNum = Number(params.page);
    const payload: PageEvidenceView = {
      submission_id: "sub-1",
      page_number: pageNum,
      file_id: "file-bank-1",
      source_filename: "axis_statement.pdf",
      page_in_file: pageNum,
      page_text: `Axis Bank Statement Page ${pageNum}\n01/08/2026 NEFT CR 120000.00`,
      text_method: TextMethod.PDF_TEXT,
      vision_confidence: null,
      detected_type: DocumentType.BANK_STATEMENT,
      confidence: "0.96",
      method: ClassificationMethod.RULE,
    };
    return HttpResponse.json(payload);
  }),
);

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  server.resetHandlers();
  activeRole = ReviewerRole.UNDERWRITER;
  activeReviewMode = "clean";
  returnEmptyMetrics = false;
  capturedMetricQueries.length = 0;
  setMockNavigationUrl("/applications/app-1/review");
});

afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Review Cockpit Shell & Manifest (FE-07)", () => {
  it("renders Tier 1 clean cockpit with Hero Strip, Cashflow chart, TierCard, and URL run switching", async () => {
    const user = userEvent.setup();
    const { container } = renderWithQuery(<CockpitShell applicationId="app-1" />);

    expect(await screen.findByText("Kaveri Precision Castings")).toBeInTheDocument();
    expect(screen.getByText("Verified monthly revenue")).toBeInTheDocument();
    expect(await screen.findByText(/Within (Policy|Limit)/i)).toBeInTheDocument();
    expect(screen.getByText(/2 AI-read pages/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(container.querySelector(".recharts-responsive-container")).not.toBeNull();
    });
    expect(screen.getByText("Low Risk · Clean Policy Fit")).toBeInTheDocument();

    // Switch historic run via selector and confirm Superseded banner & URL ?runId sync
    const selector = screen.getByLabelText("Select analysis run");
    await user.selectOptions(selector, "run-old-0");

    await waitFor(() => {
      expect(mockSearch).toContain("runId=run-old-0");
      expect(
        screen.getByText(/You are viewing an older analysis.*Switch to the latest analysis to record a decision\./i),
      ).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole("button", { name: "Switch to latest analysis" })[0]!);
    await waitFor(() => {
      expect(mockSearch).not.toContain("runId=run-old-0");
    });
  });

  it("renders Tier 4 degraded alerts, Not Computable FOIR, Manifest D-007/SKIPPED, and clickable page jump", async () => {
    const user = userEvent.setup();
    activeReviewMode = "degraded";
    setMockNavigationUrl("/applications/app-4/review");

    renderWithQuery(<CockpitShell applicationId="app-4" />);

    expect(await screen.findByText("Deccan Foundry Works")).toBeInTheDocument();
    expect(screen.getByText(/Some automated checks did not complete\./i)).toBeInTheDocument();
    expect(screen.getByText("Not Computable")).toBeInTheDocument();
    expect(screen.getByText("FND_SYS_CLASSIFIER_DEGRADED")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Documents/i }));

    await waitFor(() => {
      expect(mockSearch).toContain("tab=manifest");
    });

    expect(
      await screen.findByText(/Missing: GST Return/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Duplicate statement — left out of the totals"),
    ).toBeInTheDocument();
    expect(screen.getByText("Doesn't match its label")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "p.27" })).toBeInTheDocument();
    expect(screen.getByText(/Duplicate files left out of the totals/i)).toBeInTheDocument();

    const pageBtn = screen.getByRole("button", { name: /\[p\.1–p\.18\]/i });
    await user.click(pageBtn);

    await waitFor(() => {
      expect(mockSearch).toContain("page=1");
      expect(screen.getByText("Page 1")).toBeInTheDocument();
      expect(screen.getByText(/Axis Bank Statement Page 1/)).toBeInTheDocument();
    });
  });

  it("renders empty cashflow state cleanly when /metrics returns no series", async () => {
    returnEmptyMetrics = true;
    const { container } = renderWithQuery(<CockpitShell applicationId="app-1" />);

    expect(await screen.findByText("Kaveri Precision Castings")).toBeInTheDocument();
    await waitFor(() => {
      expect(capturedMetricQueries.length).toBeGreaterThan(0);
    });
    expect(await screen.findByText(/no monthly/i)).toBeInTheDocument();
    expect(container.querySelector(".recharts-responsive-container")).toBeNull();
  });

  it("blocks INTAKE role via RoleGuard on ApplicationReviewPage", async () => {
    activeRole = ReviewerRole.INTAKE;
    await act(async () => {
      renderWithQuery(
        <ApplicationReviewPage params={Promise.resolve({ id: "app-1" })} />,
      );
    });

    expect(await screen.findByText("Access Restricted")).toBeInTheDocument();
  });
});
