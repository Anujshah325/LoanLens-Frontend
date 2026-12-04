import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  ReviewerRole,
  Severity,
  SubmissionStatus,
  TextMethod,
  type ApplicationView,
  type FindingView,
  type ManifestView,
  type PageEvidenceView,
  type PolicyDetailView,
  type ReviewPackageView,
  type ReviewerView,
} from "@/lib/types";

const navListeners = new Set<() => void>();
let mockPathname = "/applications/app-f07/review";
let mockSearch = "tab=findings";

function setMockUrl(next: string) {
  const [path, qs = ""] = next.split("?");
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
    push: (url: string) => setMockUrl(url),
    replace: (url: string) => setMockUrl(url),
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

const FINDINGS_FIXTURE: FindingView[] = [
  {
    id: "f-low-1",
    analysis_run_id: "run-f07",
    code: "FND_INFO_STMT_GAP",
    category: FindingCategory.COMPLETENESS,
    severity: Severity.LOW,
    source: FindingSource.RULE,
    title: "Minor Date Gap Between Statements",
    description: "2-day gap detected between statement exports.",
    citations: [{ page_number: 2 }],
    values: { gap_days: "2" },
    policy_rule_id: "R_COMPLETENESS",
    confidence: null,
    created_at: "2026-12-03T10:00:00Z",
  },
  {
    id: "f-crit-1",
    analysis_run_id: "run-f07",
    code: "FND_REC_DECLARED_REVENUE_MISMATCH",
    category: FindingCategory.DECLARED_VS_PROVEN,
    severity: Severity.CRITICAL,
    source: FindingSource.RULE,
    title: "Declared vs. verified variance",
    description: "Observed monthly operating credits fall significantly below declared revenue.",
    citations: [
      { page_number: 14, transaction_id: "txn-101" },
      { page_number: 15, transaction_id: "txn-102" },
      { page_number: 16 },
      { page_number: 17 },
      { page_number: 18 },
      { page_number: 19 },
      { page_number: 20 },
    ],
    values: {
      declared: "500000.00",
      observed: "312450.00",
      difference_pct: "-37.5%",
    },
    policy_rule_id: "R_REV_VARIANCE",
    confidence: "0.95",
    created_at: "2026-12-03T10:01:00Z",
  },
  {
    id: "f-high-sys",
    analysis_run_id: "run-f07",
    code: "FND_SYS_CLASSIFIER_DEGRADED",
    category: FindingCategory.SYSTEM,
    severity: Severity.HIGH,
    source: FindingSource.SYSTEM,
    title: "Classifier Batch Degraded",
    description: "Missing mandatory GST return referenced in manifest.",
    citations: [{ page_number: null, field: "manifest" }],
    values: { unclassified_pct: "28.4%" },
    policy_rule_id: null,
    confidence: null,
    created_at: "2026-12-03T10:02:00Z",
  },
  {
    id: "f-med-ai",
    analysis_run_id: "run-f07",
    code: "FND_AI_UNEXPLAINED_TRANSFERS",
    category: FindingCategory.QUALITATIVE,
    severity: Severity.MEDIUM,
    source: FindingSource.AI,
    title: "Recurring Round-Figure Transfers",
    description: "Qualitative review noted recurring round-figure debits.",
    citations: [{ page_number: 15, quote: "NEFT ROUND TRANSFER" }],
    values: { confidence: "0.88" },
    policy_rule_id: null,
    confidence: "0.88",
    created_at: "2026-12-03T10:03:00Z",
  },
];

const MANIFEST_FIXTURE: ManifestView = {
  entries: [
    {
      document_id: "doc-bank",
      file_id: "file-bank",
      source_filename: "hdfc_apr_sep.pdf",
      doc_type: DocumentType.BANK_STATEMENT,
      page_start: 1,
      page_end: 20,
      text_method: TextMethod.LLM_VISION,
      extraction_status: ExtractionStatus.EXTRACTED,
      confidence: "0.96",
    },
  ],
  documents: [],
  missing_required_documents: [DocumentType.GST_RETURN],
  unknown_page_numbers: [],
  image_only_page_numbers: [14, 15],
  duplicate_files: [],
};

const APPLICATION_FIXTURE: ApplicationView = {
  id: "app-f07",
  external_ref: "LOS-2026-0707",
  policy_profile_key: "working_capital_small",
  status: ApplicationStatus.IN_REVIEW,
  business_name: "Narmada Agro Processing",
  applicant_name: "Vikram Patel",
  declared_pan: "ABCDE1234F",
  declared_gstin: "24ABCDE1234F1Z9",
  requested_amount: "1200000.00",
  requested_tenure_months: 24,
  requested_interest_rate_annual: "0.16",
  declared_monthly_revenue: "500000.00",
  declared_annual_turnover: "6000000.00",
  declared_existing_emi_total: "25000.00",
  loan_purpose: "Machinery working capital",
  created_by: "intake-1",
  created_at: "2026-12-02T09:00:00Z",
  updated_at: "2026-12-02T10:00:00Z",
  submitted_at: "2026-12-02T09:30:00Z",
  decided_at: null,
  latest_submission: {
    id: "sub-f07",
    version_no: 1,
    status: SubmissionStatus.PROCESSED,
    page_count: 20,
  },
  current_analysis_run: {
    id: "run-f07",
    status: AnalysisRunStatus.AWAITING_DECISION,
    risk_tier: 3,
  },
  decision: null,
};

const POLICY_FIXTURE: PolicyDetailView = {
  profile_key: "working_capital_small",
  version: "1.0.0",
  is_active: true,
  content_hash: "123456abcdef",
  loaded_at: "2026-12-01T00:00:00Z",
  content: {
    profile_key: "working_capital_small",
    version: "1.0.0",
    name: "Working Capital Small",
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
    tolerances: {},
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

const REVIEW_FIXTURE: ReviewPackageView = {
  application: APPLICATION_FIXTURE,
  analysis_run: {
    id: "run-f07",
    status: AnalysisRunStatus.AWAITING_DECISION,
    policy_profile_key: "working_capital_small",
    policy_version: "1.0.0",
    llm_provider: "google",
    llm_model: "gemini-2.5-flash",
    prompt_versions: { qualitative: "v1.0" },
  },
  risk_tier: 3,
  tier_reasons: [
    { source: "SEVERITY", ref: "CRITICAL", tier: 3 },
  ],
  comments_required: true,
  manifest: MANIFEST_FIXTURE,
  key_metrics: {
    verified_monthly_revenue: "312450.00",
    detected_emi_total: "25000.00",
    proposed_emi: "58755.00",
    foir_ratio: "0.48",
    bounce_count: "1",
    negative_balance_days: "0",
    cash_deposit_ratio: "0.08",
  },
  findings: FINDINGS_FIXTURE,
  memo_draft_markdown: "",
};

const capturedFindingQueries: string[] = [];
const capturedPageCalls: string[] = [];

const server = setupServer(
  http.get("/api/auth/session", () => {
    const reviewer: ReviewerView = {
      id: "uw-1",
      display_name: "Kiran Underwriter",
      email: "kiran@lender.test",
      role: ReviewerRole.UNDERWRITER,
      is_active: true,
      created_at: "2026-12-01T00:00:00Z",
      last_used_at: null,
      deactivated_at: null,
    };
    return HttpResponse.json({ authenticated: true, reviewer });
  }),
  http.get("/api/proxy/policies/:key", () => HttpResponse.json(POLICY_FIXTURE)),
  http.get("/api/proxy/applications/:id", () => HttpResponse.json(APPLICATION_FIXTURE)),
  http.get("/api/proxy/applications/:id/review", () => HttpResponse.json(REVIEW_FIXTURE)),
  http.get("/api/proxy/applications/:id/metrics", () => HttpResponse.json({ metrics: [] })),
  http.get("/api/proxy/applications/:id/manifest", () => HttpResponse.json(MANIFEST_FIXTURE)),
  http.get("/api/proxy/applications/:id/findings", ({ request }) => {
    const url = new URL(request.url);
    capturedFindingQueries.push(url.search);
    const sev = url.searchParams.get("severity");
    const src = url.searchParams.get("source");
    const filtered = FINDINGS_FIXTURE.filter(
      (f) => (!sev || f.severity === sev) && (!src || f.source === src),
    );
    return HttpResponse.json(filtered);
  }),
  http.get("/api/proxy/applications/:id/pages/:page", ({ params }) => {
    const pageStr = String(params.page);
    capturedPageCalls.push(pageStr);
    if (pageStr === "null" || pageStr === "undefined") {
      return HttpResponse.json(
        { error: { code: "ERR_VALIDATION", message: "Invalid page number" } },
        { status: 422 },
      );
    }
    if (pageStr === "99") {
      return HttpResponse.json(
        { error: { code: "ERR_NOT_FOUND", message: "Page 99 does not exist" } },
        { status: 404 },
      );
    }
    const pageNum = Number(pageStr);
    const payload: PageEvidenceView = {
      submission_id: "sub-f07",
      page_number: pageNum,
      file_id: "file-bank",
      source_filename: "hdfc_apr_sep.pdf",
      page_in_file: pageNum - 10,
      page_text:
        pageNum === 14
          ? "HDFC SCAN PAGE 14 <script>alert(1)</script>\n02/09/2026 NEFT CR 3,12,450.00"
          : `HDFC PAGE ${pageNum}\n03/09/2026 NEFT ROUND TRANSFER 50,000.00`,
      text_method: pageNum === 14 ? TextMethod.LLM_VISION : TextMethod.PDF_TEXT,
      vision_confidence: pageNum === 14 ? "0.89" : null,
      detected_type: DocumentType.BANK_STATEMENT,
      confidence: "0.96",
      method: ClassificationMethod.LLM,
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
  capturedFindingQueries.length = 0;
  capturedPageCalls.length = 0;
  setMockUrl("/applications/app-f07/review?tab=findings");
});

afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Findings Explorer & Slide-Over Evidence Inspector (FE-08)", () => {
  it("orders findings CRITICAL->LOW, supports severity/source filtering, overflow citations, and j/k keyboard nav", async () => {
    const user = userEvent.setup();
    const { container } = renderWithQuery(<CockpitShell applicationId="app-f07" />);

    expect(await screen.findByText("Declared vs. verified variance")).toBeInTheDocument();

    // Check CRITICAL -> HIGH -> MEDIUM -> LOW order
    const cards = Array.from(container.querySelectorAll("[data-finding-id]"));
    expect(cards.map((c) => c.getAttribute("data-finding-id"))).toEqual([
      "f-crit-1",
      "f-high-sys",
      "f-med-ai",
      "f-low-1",
    ]);

    // First finding has 7 citations: 5 shown inline + "+2 more" toggle
    expect(screen.getByRole("button", { name: "+2 more" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "+2 more" }));
    expect(screen.getByRole("button", { name: /\[p\.20\]/ })).toBeInTheDocument();

    // Keyboard j / k navigation updates selected finding without scrolling crash
    expect(cards[0]).toHaveAttribute("data-selected", "true");
    fireEvent.keyDown(window, { key: "j" });
    await waitFor(() => {
      expect(container.querySelector('[data-finding-id="f-high-sys"]')).toHaveAttribute(
        "data-selected",
        "true",
      );
    });
    fireEvent.keyDown(window, { key: "k" });
    await waitFor(() => {
      expect(container.querySelector('[data-finding-id="f-crit-1"]')).toHaveAttribute(
        "data-selected",
        "true",
      );
    });

    // Source filter triggers server /findings?source=AI
    await user.click(screen.getByRole("button", { name: "AI" }));
    await waitFor(() => {
      expect(capturedFindingQueries.some((q) => q.includes("source=AI"))).toBe(true);
      expect(screen.getByText("Recurring Round-Figure Transfers")).toBeInTheDocument();
      expect(screen.queryByText("Declared vs. verified variance")).not.toBeInTheDocument();
    });
  });

  it("opens Evidence Drawer on [p.14] with LLM_VISION provenance, escaped script text, quote highlight, and [ / ] stepping", async () => {
    const user = userEvent.setup();
    const { container } = renderWithQuery(<CockpitShell applicationId="app-f07" />);

    expect(await screen.findByText("Declared vs. verified variance")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /\[p\.14\]/ }));

    expect(await screen.findByText("Page 14")).toBeInTheDocument();
    expect(mockSearch).toContain("page=14");
    expect(screen.getByText("hdfc_apr_sep.pdf")).toBeInTheDocument();
    expect(screen.getByText("p. 4 in file")).toBeInTheDocument();
    expect(screen.getByText("LLM Vision Transcription")).toBeInTheDocument();
    expect(screen.getByText("LLM_VISION")).toBeInTheDocument();
    expect(screen.getByText("Vision confidence: 89%")).toBeInTheDocument();

    // Script tags inside page_text render strictly as escaped plain text
    const pre = container.querySelector("pre");
    expect(pre).not.toBeNull();
    expect(pre?.textContent).toContain("<script>alert(1)</script>");
    expect(pre?.querySelector("script")).toBeNull();

    // Soft prefetch should have requested page 15 as well
    await waitFor(() => {
      expect(capturedPageCalls).toContain("15");
    });

    // Keyboard ] steps to page 15, [ steps back to page 14
    fireEvent.keyDown(window, { key: "]" });
    expect(await screen.findByText("Page 15")).toBeInTheDocument();
    expect(mockSearch).toContain("page=15");

    fireEvent.keyDown(window, { key: "[" });
    expect(await screen.findByText("Page 14")).toBeInTheDocument();

    // Clicking AI finding quote citation highlights quote inside page 15 safely
    await user.click(screen.getByRole("button", { name: /^\[p\.15\]$/ }));
    const mark = await screen.findByText("NEFT ROUND TRANSFER");
    expect(mark.tagName).toBe("MARK");
  });

  it("routes [manifest] field citation to Manifest tab without calling /pages/null and renders 404 ERR_NOT_FOUND cleanly", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CockpitShell applicationId="app-f07" />);

    expect(await screen.findByText("Classifier Batch Degraded")).toBeInTheDocument();

    const manifestChip = screen.getByRole("button", { name: "[manifest]" });
    await user.click(manifestChip);

    await waitFor(() => {
      expect(mockSearch).toContain("tab=manifest");
    });
    expect(
      await screen.findByText(/Missing Mandatory: GST Return \(GST_RETURN\)/i),
    ).toBeInTheDocument();
    expect(capturedPageCalls).not.toContain("null");
    expect(capturedPageCalls).not.toContain("undefined");

    // Directly navigate URL to ?page=99 to test 404 ERR_NOT_FOUND drawer recovery
    act(() => {
      setMockUrl("/applications/app-f07/review?tab=findings&page=99");
    });
    expect(await screen.findByText("Page not found in this submission")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close Page Inspector" }));
    await waitFor(() => {
      expect(mockSearch).not.toContain("page=99");
    });
  });
});
