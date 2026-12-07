import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { useSyncExternalStore, type ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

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
  Severity,
  SubmissionStatus,
  TextMethod,
  type ApplicationView,
  type FindingView,
  type ManifestView,
  type MetricView,
  type PageEvidenceView,
  type PolicyDetailView,
  type ReviewPackageView,
} from "@/lib/types";

const navListeners = new Set<() => void>();
let mockPathname = "/applications/app-p23/review";
let mockSearch = "";

function setMockNavigationUrl(url: string) {
  const [path, qs = ""] = url.split("?");
  if (path) {
    mockPathname = path;
  }
  mockSearch = qs;
  for (const cb of navListeners) {
    cb();
  }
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
  profile_key: "term_loan_mid",
  version: "1.0.0",
  is_active: true,
  content_hash: "deadbeef12345678",
  loaded_at: "2026-12-01T00:00:00Z",
  content: {
    profile_key: "term_loan_mid",
    version: "1.0.0",
    name: "Term Loan Mid",
    description: "Mid-ticket term loan underwriting with GST, ITR, Financials, and Bureau",
    currency: "INR",
    ticket_size: { min: "5000000.00", max: "20000000.00" },
    tenure_months: { min: 12, max: 60 },
    default_interest_rate_annual: "0.14",
    required_documents: [
      { type: DocumentType.BANK_STATEMENT, severity_if_missing: Severity.HIGH },
      { type: DocumentType.GST_RETURN, severity_if_missing: Severity.HIGH },
      { type: DocumentType.ITR, severity_if_missing: Severity.HIGH },
      { type: DocumentType.BUREAU_REPORT, severity_if_missing: Severity.HIGH },
    ],
    extraction: {},
    metrics: {},
    tolerances: {
      gst_bank_ratio_min: "0.70",
      gst_bank_ratio_max: "1.30",
      itr_gst_pct: "0.15",
      financials_gst_pct: "0.15",
    },
    limits: {
      foir_max: "0.55",
      dscr_min: "1.25",
      dpd_high: 30,
      dpd_critical: 90,
      enquiries_6m_max: 6,
    },
    severity_overrides: {},
    ai_findings: {},
    tier_rules: [],
    review: {
      comments_required_from_tier: 3,
      sla_hours_by_tier: { "1": 4, "2": 8, "3": 24, "4": 48 },
    },
  },
};

const APPLICATION: ApplicationView = {
  id: "app-p23",
  external_ref: "LOS-2026-P23",
  policy_profile_key: "term_loan_mid",
  status: ApplicationStatus.IN_REVIEW,
  business_name: "Kaveri Precision Castings",
  applicant_name: "Meenakshi Rao",
  declared_pan: "AABCK1234L",
  declared_gstin: "29AABCK1234L1Z5",
  requested_amount: "7500000.00",
  requested_tenure_months: 36,
  requested_interest_rate_annual: "0.14",
  declared_monthly_revenue: "1500000.00",
  declared_annual_turnover: "18000000.00",
  declared_existing_emi_total: "80000.00",
  loan_purpose: "CNC machinery expansion",
  created_by: "intake-1",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-04T09:00:00Z",
  submitted_at: "2026-12-04T08:00:00Z",
  decided_at: null,
  latest_submission: {
    id: "sub-p23",
    version_no: 1,
    status: SubmissionStatus.PROCESSED,
    page_count: 30,
  },
  current_analysis_run: {
    id: "run-p23",
    status: AnalysisRunStatus.AWAITING_DECISION,
    risk_tier: 3,
  },
  decision: null,
};

const MANIFEST: ManifestView = {
  entries: [
    {
      document_id: "doc-bank-1",
      doc_type: DocumentType.BANK_STATEMENT,
      page_start: 1,
      page_end: 12,
      confidence: "0.97",
      source_filename: "kaveri_bank.pdf",
      type_verified: true,
      text_method: TextMethod.PDF_TEXT,
      extraction_status: ExtractionStatus.EXTRACTED,
    },
    {
      document_id: "doc-gst-1",
      doc_type: DocumentType.GST_RETURN,
      page_start: 13,
      page_end: 20,
      confidence: "0.95",
      source_filename: "kaveri_gstr3b.pdf",
      type_verified: true,
      text_method: TextMethod.LLM_VISION,
      extraction_status: ExtractionStatus.EXTRACTED,
    },
  ],
  missing_required_documents: [],
  unknown_page_numbers: [],
  image_only_page_numbers: [],
};

const PHASE_23_FINDINGS: FindingView[] = [
  {
    id: "f-xdoc-gst",
    analysis_run_id: "run-p23",
    code: "FND_XDOC_GST_VS_BANK",
    category: FindingCategory.CROSS_DOCUMENT,
    severity: Severity.HIGH,
    source: FindingSource.RULE,
    title: "GSTR-3B turnover diverges from bank operating inflows",
    description: "Aligned GSTR-3B sales represent 64.0% of verified operating bank credits.",
    citations: [{ page_number: 13, field: "gst_turnover" }],
    values: { gst_to_bank_ratio: "0.6400", allowed_min: "0.70" },
    policy_rule_id: "RULE_XDOC_GST_BANK",
    confidence: null,
    created_at: "2026-12-04T09:00:00Z",
  },
  {
    id: "f-pol-dscr",
    analysis_run_id: "run-p23",
    code: "FND_POL_DSCR_BELOW_MIN",
    category: FindingCategory.POLICY_LIMIT,
    severity: Severity.HIGH,
    source: FindingSource.RULE,
    title: "Debt Service Coverage Ratio below policy minimum",
    description: "Computed DSCR of 1.12x is below required policy floor of 1.25x.",
    citations: [{ page_number: 22, field: "dscr" }],
    values: { dscr: "1.12", dscr_min: "1.25" },
    policy_rule_id: "RULE_DSCR_MIN",
    confidence: null,
    created_at: "2026-12-04T09:00:00Z",
  },
  {
    id: "f-pol-dpd",
    analysis_run_id: "run-p23",
    code: "FND_POL_BUREAU_DPD",
    category: FindingCategory.POLICY_LIMIT,
    severity: Severity.HIGH,
    source: FindingSource.RULE,
    title: "Recent 12-month bureau delinquency observed",
    description: "Maximum 45 DPD recorded on an active commercial machinery loan.",
    citations: [{ page_number: 27, field: "bureau_max_dpd_12m" }],
    values: { bureau_max_dpd_12m: "45" },
    policy_rule_id: "RULE_BUREAU_DPD",
    confidence: null,
    created_at: "2026-12-04T09:00:00Z",
  },
  {
    id: "f-ai-quote",
    analysis_run_id: "run-p23",
    code: "FND_AI_CONTINGENT_LIABILITY",
    category: FindingCategory.BANKING_BEHAVIOUR,
    severity: Severity.MEDIUM,
    source: FindingSource.AI,
    title: "Auditor note highlights disputed tax demand under appeal",
    description:
      "Audited notes reference an unresolved indirect tax demand not included in cashflow.",
    citations: [
      {
        document_id: "doc-gst-1",
        page_number: 14,
        quote: "Disputed tax demand Rs. 6.40 lakh pending tribunal <script>alert(1)</script>",
      },
    ],
    values: {},
    policy_rule_id: null,
    confidence: "0.91",
    created_at: "2026-12-04T09:00:00Z",
  },
];

const PHASE_23_METRICS: MetricView[] = [
  {
    metric_key: "monthly_operating_credits",
    period: "2026-07",
    value: "1200000.00",
    unit: MetricUnit.INR,
    details: {},
  },
  {
    metric_key: "monthly_gst_turnover",
    period: "2026-07",
    value: "750000.00",
    unit: MetricUnit.INR,
    details: {},
  },
  {
    metric_key: "monthly_operating_credits",
    period: "2026-08",
    value: "1300000.00",
    unit: MetricUnit.INR,
    details: {},
  },
  {
    metric_key: "monthly_gst_turnover",
    period: "2026-08",
    value: "850000.00",
    unit: MetricUnit.INR,
    details: {},
  },
];

let mode: "phase23" | "phase1_only" = "phase23";

const server = setupServer(
  http.get("/api/proxy/policies/:key", () => HttpResponse.json(POLICY_DETAIL)),
  http.get("/api/proxy/applications/:id", () => HttpResponse.json(APPLICATION)),
  http.get("/api/proxy/applications/:id/review", () => {
    const pkg: ReviewPackageView =
      mode === "phase23"
        ? {
            application: APPLICATION,
            analysis_run: {
              id: "run-p23",
              status: AnalysisRunStatus.AWAITING_DECISION,
              policy_profile_key: "term_loan_mid",
              policy_version: "1.0.0",
              prompt_versions: { ai_review: "2.0" },
              llm_provider: "anthropic",
              llm_model: "claude-sonnet-4-5",
            },
            risk_tier: 3,
            tier_reasons: [{ source: "RULE", ref: "RULE_DSCR_MIN", tier: 3 }],
            comments_required: true,
            manifest: MANIFEST,
            key_metrics: {
              verified_monthly_revenue: "1250000.00",
              detected_emi_total: "65000.00",
              proposed_emi: "256000.00",
              foir_ratio: "0.42",
              bounce_count: "1",
              negative_balance_days: "0",
              cash_deposit_ratio: "0.04",
              gst_turnover_window_total: "1600000.00",
              gst_to_bank_ratio: "0.6400",
              gst_filing_gap_count: "2",
              gst_late_filing_count: "1",
              itr_latest_turnover: "14500000.00",
              itr_latest_total_income: "1900000.00",
              itr_to_gst_annual_ratio: "0.7850",
              dscr: "1.12",
              leverage_ratio: "1.85",
              current_ratio: "1.18",
              bureau_max_dpd_12m: "45",
              bureau_active_accounts: "4",
              bureau_enquiries_6m: "8",
              bureau_emi_total: "65000.00",
            },
            findings: PHASE_23_FINDINGS,
            memo_draft_markdown: "# Credit Memo Draft",
          }
        : {
            application: APPLICATION,
            analysis_run: {
              id: "run-p1",
              status: AnalysisRunStatus.AWAITING_DECISION,
              policy_profile_key: "working_capital_small",
              policy_version: "1.0.0",
              prompt_versions: {},
              llm_provider: "anthropic",
              llm_model: "claude-sonnet-4-5",
            },
            risk_tier: 1,
            tier_reasons: [],
            comments_required: false,
            manifest: MANIFEST,
            key_metrics: {
              verified_monthly_revenue: "500000.00",
              detected_emi_total: "20000.00",
              proposed_emi: "45000.00",
              foir_ratio: "0.25",
              bounce_count: "0",
              negative_balance_days: "0",
              cash_deposit_ratio: "0.01",
            },
            findings: [],
            memo_draft_markdown: "# Clean Memo",
          };
    return HttpResponse.json(pkg);
  }),
  http.get("/api/proxy/applications/:id/metrics", () =>
    HttpResponse.json({ metrics: mode === "phase23" ? PHASE_23_METRICS : [] }),
  ),
  http.get("/api/proxy/applications/:id/manifest", () => HttpResponse.json(MANIFEST)),
  http.get("/api/proxy/applications/:id/findings", () =>
    HttpResponse.json({ items: mode === "phase23" ? PHASE_23_FINDINGS : [] }),
  ),
  http.get("/api/proxy/applications/:id/transactions", () =>
    HttpResponse.json({ items: [], next_cursor: null }),
  ),
  http.get("/api/proxy/applications/:id/pages/:page", ({ params }) => {
    const page: PageEvidenceView = {
      submission_id: "sub-p23",
      page_number: Number(params.page),
      file_id: "file-gst",
      source_filename: "kaveri_gstr3b.pdf",
      page_in_file: 2,
      page_text:
        "Notes on Contingent Liabilities:\nDisputed tax demand Rs. 6.40 lakh pending tribunal <script>alert(1)</script> before appellate authority.",
      text_method: TextMethod.LLM_VISION,
      vision_confidence: "0.93",
      detected_type: DocumentType.GST_RETURN,
      confidence: "0.95",
      method: ClassificationMethod.LLM,
    };
    return HttpResponse.json(page);
  }),
  http.get("/api/auth/session", () =>
    HttpResponse.json({
      authenticated: true,
      reviewer: {
        id: "uw-p23",
        display_name: "Usha Underwriter",
        email: "usha@loanlens.test",
        role: "UNDERWRITER",
        is_active: true,
        created_at: "2026-12-01T00:00:00Z",
        last_used_at: null,
        deactivated_at: null,
      },
    }),
  ),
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
  mode = "phase23";
  mockPathname = "/applications/app-p23/review";
  mockSearch = "";
});

afterAll(() => {
  server.close();
});

function renderCockpit() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return render(<CockpitShell applicationId="app-p23" />, { wrapper: Wrapper });
}

describe("Phase 2-3 Cross-Doc, Bureau/DSCR, AI Quotes & Keyboard Accessibility (FE-13)", () => {
  it("surfaces Overview teaser, renders Phase 2-3 GST/Bank table, Bureau/DSCR breach badges, and AI quote [p.14] jump", async () => {
    const user = userEvent.setup();
    const { container } = renderCockpit();

    expect(await screen.findByText("Kaveri Precision Castings")).toBeInTheDocument();
    const cta = await screen.findByRole("button", { name: /Open cross-checks & AI/i });
    await user.click(cta);

    const crossDocCard = (
      await screen.findByText("Cross-Document Reconciliation (GST · ITR · Financials)")
    ).closest("div.rounded-lg") as HTMLElement;
    expect(within(crossDocCard).getByText("₹16,00,000.00")).toBeInTheDocument();
    expect(within(crossDocCard).getAllByText("64.0%").length).toBeGreaterThanOrEqual(1);
    expect(within(crossDocCard).getByText("Variance")).toBeInTheDocument();
    expect(within(crossDocCard).getByText("78.5%")).toBeInTheDocument();

    // Aligned GST Monthly vs. Bank table rows (exact string paise subtraction: 7.5L - 12L = -4.5L)
    expect(within(crossDocCard).getByText("2026-07")).toBeInTheDocument();
    expect(within(crossDocCard).getByText(/-₹4,50,000\.00 \(-37\.5%\)/)).toBeInTheDocument();
    expect(within(crossDocCard).getByText("2026-08")).toBeInTheDocument();

    // Bureau / DSCR metrics & policy limit checks
    const bureauCard = screen
      .getByText("Bureau Conduct & Debt Service Coverage (DSCR)")
      .closest("div.rounded-lg") as HTMLElement;
    expect(within(bureauCard).getByText("1.12x")).toBeInTheDocument();
    expect(within(bureauCard).getByText("Below Min")).toBeInTheDocument();
    expect(within(bureauCard).getByText("45 days")).toBeInTheDocument();
    expect(within(bureauCard).getByText("Elevated DPD")).toBeInTheDocument();
    expect(within(bureauCard).getByText("₹65,000.00")).toBeInTheDocument();
    expect(within(bureauCard).getByText("High Volume")).toBeInTheDocument();

    // AI Qualitative Quote rendered strictly escaped (zero <script> elements injected)
    expect(container.querySelector("script")).toBeNull();
    expect(
      screen.getByText(/Disputed tax demand Rs\. 6\.40 lakh pending tribunal <script>alert\(1\)<\/script>/i),
    ).toBeInTheDocument();

    const aiPanel = screen
      .getByText("AI Qualitative Review & Verbatim Quotes")
      .closest("div.rounded-lg") as HTMLElement;
    const page14Button = within(aiPanel).getByRole("button", { name: /^Page 14\b/i });
    await user.click(page14Button);

    await waitFor(() => expect(mockSearch).toContain("page=14"));
    expect(await screen.findByText(/LLM Vision Transcription/i)).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
  });

  it("supports ArrowRight/ArrowLeft tab keyboard navigation and dormant Phase 2-3 state", async () => {
    mode = "phase1_only";
    const user = userEvent.setup();
    renderCockpit();

    const overviewTab = await screen.findByRole("tab", { name: /Overview/i });
    expect(
      screen.queryByRole("button", { name: /Open cross-checks & AI/i }),
    ).not.toBeInTheDocument();

    overviewTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Findings/i })).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Cross-checks & AI/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    expect(
      await screen.findByText(/No GST, ITR, or Financials cross-document metrics recorded/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No Bureau Report or Audited Financials metrics recorded/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No qualitative AI findings recorded in this analysis run\./i),
    ).toBeInTheDocument();
  });

  it("opens highlighted finding citation in Page Viewer on Enter key", async () => {
    mockSearch = "tab=findings";
    const user = userEvent.setup();
    renderCockpit();

    expect(await screen.findByText("FND_XDOC_GST_VS_BANK")).toBeInTheDocument();
    await user.keyboard("j");
    await user.keyboard("{Enter}");

    await waitFor(() => expect(mockSearch).toContain("page=22"));
  });
});
