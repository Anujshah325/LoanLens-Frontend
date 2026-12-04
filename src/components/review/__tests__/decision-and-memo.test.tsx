import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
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
  DecisionType,
  DocumentType,
  ExtractionStatus,
  ReviewerRole,
  Severity,
  SubmissionStatus,
  TextMethod,
  type ApplicationView,
  type CreditMemoView,
  type ManifestView,
  type PageEvidenceView,
  type PolicyDetailView,
  type ReviewPackageView,
  type ReviewerView,
} from "@/lib/types";

const navListeners = new Set<() => void>();
let mockPathname = "/applications/app-f09/review";
let mockSearch = "";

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

const MANIFEST_FIXTURE: ManifestView = {
  entries: [
    {
      document_id: "doc-bank",
      file_id: "file-bank",
      source_filename: "bank.pdf",
      doc_type: DocumentType.BANK_STATEMENT,
      page_start: 1,
      page_end: 14,
      text_method: TextMethod.PDF_TEXT,
      extraction_status: ExtractionStatus.EXTRACTED,
      confidence: "0.95",
    },
  ],
  documents: [],
  missing_required_documents: [],
  unknown_page_numbers: [],
  image_only_page_numbers: [],
  duplicate_files: [],
};

function makeApplication(overrides: Partial<ApplicationView> = {}): ApplicationView {
  return {
    id: "app-f09",
    external_ref: "LOS-2026-0909",
    policy_profile_key: "working_capital_small",
    status: ApplicationStatus.IN_REVIEW,
    business_name: "Vindhya Steel Craft",
    applicant_name: "Rajesh Verma",
    declared_pan: "ABCDE1234F",
    declared_gstin: "27ABCDE1234F1Z5",
    requested_amount: "1500000.00",
    requested_tenure_months: 24,
    requested_interest_rate_annual: "0.16",
    declared_monthly_revenue: "500000.00",
    declared_annual_turnover: "6000000.00",
    declared_existing_emi_total: "25000.00",
    loan_purpose: "Working capital",
    created_by: "intake-creator-1",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-02T10:00:00Z",
    submitted_at: "2026-12-01T10:05:00Z",
    decided_at: null,
    latest_submission: {
      id: "sub-f09",
      version_no: 1,
      status: SubmissionStatus.PROCESSED,
      page_count: 14,
    },
    current_analysis_run: {
      id: "run-f09-cur",
      status: AnalysisRunStatus.AWAITING_DECISION,
      risk_tier: 3,
    },
    decision: null,
    ...overrides,
  };
}

const POLICY_FIXTURE: PolicyDetailView = {
  profile_key: "working_capital_small",
  version: "1.0.0",
  is_active: true,
  content_hash: "deadbeef1234",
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

let sessionReviewer: ReviewerView;
let serverApp: ApplicationView;
let commentsRequiredFlag = true;
let decisionPostMode: "accept_approve" | "stale_409" | "comments_422" | "race_processing" =
  "accept_approve";
let pollStep = 0;
let capturedDecisionPayload: Record<string, unknown> | null = null;
let serverMemo: CreditMemoView;

function resetServerFixtures() {
  sessionReviewer = {
    id: "uw-f09-1",
    display_name: "Meera Underwriter",
    email: "meera@lender.test",
    role: ReviewerRole.UNDERWRITER,
    is_active: true,
    created_at: "2026-12-01T00:00:00Z",
    last_used_at: null,
    deactivated_at: null,
  };
  serverApp = makeApplication();
  commentsRequiredFlag = true;
  decisionPostMode = "accept_approve";
  pollStep = 0;
  capturedDecisionPayload = null;
  serverMemo = {
    id: "memo-1",
    application_id: "app-f09",
    analysis_run_id: "run-f09-cur",
    decision_id: null,
    version: 1,
    content_markdown:
      "# Credit Review Memo — Vindhya Steel Craft\n\n| Item | Declared | Verified |\n|---|---|---|\n| Revenue | ₹5,00,000.00 | ₹3,12,450.00 |\n\nUnsafe payload: <img src=x onerror=\"alert(1)\" /> <script>alert(2)</script>",
    content_hash: "a1b2c3d4e5f67890abcdef1234567890a1b2c3d4e5f67890abcdef1234567890",
    generated_at: "2026-12-04T09:00:00Z",
  };
}

resetServerFixtures();

const server = setupServer(
  http.get("/api/auth/session", () =>
    HttpResponse.json({ authenticated: true, reviewer: sessionReviewer }),
  ),
  http.get("/api/proxy/policies/:key", () => HttpResponse.json(POLICY_FIXTURE)),
  http.get("/api/proxy/applications/:id", () => {
    if (decisionPostMode === "accept_approve" && pollStep > 0) {
      pollStep += 1;
      if (pollStep >= 2) {
        serverApp = {
          ...serverApp,
          status: ApplicationStatus.REFERRED_FOR_SANCTION,
          decided_at: "2026-12-04T09:10:00Z",
          decision: {
            decision: DecisionType.APPROVED,
            reviewer_id: sessionReviewer.id,
            decided_at: "2026-12-04T09:10:00Z",
            comments: String(capturedDecisionPayload?.comments ?? ""),
          },
        };
        serverMemo = {
          ...serverMemo,
          decision_id: "dec-1",
          version: 2,
          content_markdown: "# Final Credit Review Memo\n\nDecision: APPROVED",
        };
      }
    } else if (decisionPostMode === "race_processing" && pollStep > 0) {
      serverApp = {
        ...serverApp,
        status: ApplicationStatus.PROCESSING,
      };
    }
    return HttpResponse.json(serverApp);
  }),
  http.get("/api/proxy/applications/:id/review", () => {
    const review: ReviewPackageView = {
      application: serverApp,
      analysis_run: {
        id: serverApp.current_analysis_run?.id ?? "run-f09-cur",
        status:
          serverApp.status === ApplicationStatus.REFERRED_FOR_SANCTION
            ? AnalysisRunStatus.COMPLETED
            : AnalysisRunStatus.AWAITING_DECISION,
        policy_profile_key: "working_capital_small",
        policy_version: "1.0.0",
        llm_provider: "google",
        llm_model: "gemini-2.5-flash",
        prompt_versions: {},
      },
      risk_tier: serverApp.current_analysis_run?.risk_tier ?? 3,
      tier_reasons: [{ source: "SEVERITY", ref: "CRITICAL", tier: 3 }],
      comments_required: commentsRequiredFlag,
      manifest: MANIFEST_FIXTURE,
      key_metrics: {
        verified_monthly_revenue: "312450.00",
        detected_emi_total: "25000.00",
        proposed_emi: "73400.00",
        foir_ratio: "0.49",
        bounce_count: "1",
        negative_balance_days: "0",
        cash_deposit_ratio: "0.08",
      },
      findings: [],
      memo_draft_markdown: serverMemo.content_markdown,
    };
    return HttpResponse.json(review);
  }),
  http.get("/api/proxy/applications/:id/metrics", () => HttpResponse.json({ metrics: [] })),
  http.get("/api/proxy/applications/:id/manifest", () => HttpResponse.json(MANIFEST_FIXTURE)),
  http.get("/api/proxy/applications/:id/memo", () => HttpResponse.json(serverMemo)),
  http.get("/api/proxy/applications/:id/pages/:page", ({ params }) => {
    const pageNum = Number(params.page);
    const payload: PageEvidenceView = {
      submission_id: "sub-f09",
      page_number: pageNum,
      file_id: "file-bank",
      source_filename: "bank.pdf",
      page_in_file: pageNum,
      page_text: `Bank page ${pageNum} verified`,
      text_method: TextMethod.PDF_TEXT,
      vision_confidence: null,
      detected_type: DocumentType.BANK_STATEMENT,
      confidence: "0.95",
      method: ClassificationMethod.RULE,
    };
    return HttpResponse.json(payload);
  }),
  http.post("/api/proxy/applications/:id/decision", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    capturedDecisionPayload = body;

    if (decisionPostMode === "stale_409") {
      return HttpResponse.json(
        {
          error: {
            code: "ERR_STALE_ANALYSIS",
            message: "Submission v2 superseded run-f09-cur.",
          },
        },
        { status: 409 },
      );
    }

    if (decisionPostMode === "comments_422") {
      return HttpResponse.json(
        {
          error: {
            code: "ERR_COMMENTS_REQUIRED",
            message: "Comments are mandatory at Risk Tier 3+.",
          },
        },
        { status: 422 },
      );
    }

    pollStep = 1;
    return HttpResponse.json(
      {
        status: "ACCEPTED",
        application_id: "app-f09",
        expected_status: ApplicationStatus.REFERRED_FOR_SANCTION,
      },
      { status: 202 },
    );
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
  resetServerFixtures();
  setMockUrl("/applications/app-f09/review");
});

afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Human Decision Dock & Credit Memo Viewer (FE-10)", () => {
  it("keeps radios unselected by default, preserves drafts across Page Viewer toggle, enforces mandatory comments, and polls 202 -> REFERRED_FOR_SANCTION", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CockpitShell applicationId="app-f09" />);

    expect(await screen.findByText("Select Credit Decision")).toBeInTheDocument();

    // Neither Approve nor Reject is checked by default (FR-09)
    const approveRadio = screen.getByRole("radio", { name: /Approve/i });
    const rejectRadio = screen.getByRole("radio", { name: /Reject/i });
    expect(approveRadio).not.toBeChecked();
    expect(rejectRadio).not.toBeChecked();

    // Select Approve, submit button stays disabled when comments_required=true and empty
    await user.click(approveRadio);
    const submitBtn = screen.getByRole("button", { name: "Record Final Decision" });
    expect(submitBtn).toBeDisabled();

    const commentsInput = screen.getByLabelText("Underwriter Comments");
    await user.type(commentsInput, "Verified cashflows against bank statement.");

    // Toggle to Page Viewer and back — draft comments & radio remain intact
    await user.click(screen.getByRole("button", { name: /Page Viewer/i }));
    expect(screen.getByText(/Click any/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Decision$/i }));
    expect(screen.getByLabelText("Underwriter Comments")).toHaveValue(
      "Verified cashflows against bank statement.",
    );
    expect(screen.getByRole("radio", { name: /Approve/i })).toBeChecked();

    // Open confirmation dialog and submit
    await user.click(screen.getByRole("button", { name: "Record Final Decision" }));
    expect(screen.getByRole("dialog", { name: "Confirm Final Decision" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirm Decision" }));

    expect(capturedDecisionPayload).toEqual({
      decision: DecisionType.APPROVED,
      comments: "Verified cashflows against bank statement.",
      analysis_run_id: "run-f09-cur",
    });

    // Polling settles 202 -> REFERRED_FOR_SANCTION and shows Final Decision Summary Card
    expect(
      await screen.findByText(/Final Decision: APPROVED/i, {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText("REFERRED_FOR_SANCTION")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Record Final Decision" })).not.toBeInTheDocument();
  });

  it("blocks ADMIN and creator SoD reviewers without exposing submit controls", async () => {
    sessionReviewer = { ...sessionReviewer, role: ReviewerRole.ADMIN };
    const { unmount } = renderWithQuery(<CockpitShell applicationId="app-f09" />);
    expect(
      await screen.findByText(
        "Admin view — Decisions can only be submitted by an Underwriter (API_SPEC §1).",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Record Final Decision" })).not.toBeInTheDocument();
    unmount();

    // Now test UNDERWRITER who created the application (D-024 SoD block)
    sessionReviewer = {
      ...sessionReviewer,
      id: "intake-creator-1",
      role: ReviewerRole.UNDERWRITER,
    };
    renderWithQuery(<CockpitShell applicationId="app-f09" />);
    expect(
      await screen.findByText(
        "Segregation of Duties: The creator of this application cannot record its credit decision (D-024).",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Record Final Decision" })).not.toBeInTheDocument();
  });

  it("opens StaleRunDialog on 409 ERR_STALE_ANALYSIS, focuses textarea on 422 ERR_COMMENTS_REQUIRED, and handles 202->PROCESSING race", async () => {
    const user = userEvent.setup();
    commentsRequiredFlag = false;
    decisionPostMode = "comments_422";

    renderWithQuery(<CockpitShell applicationId="app-f09" />);
    await user.click(await screen.findByRole("radio", { name: /Reject/i }));
    await user.click(screen.getByRole("button", { name: "Record Final Decision" }));
    await user.click(screen.getByRole("button", { name: "Confirm Decision" }));

    expect(
      await screen.findByText("Comments are mandatory at Risk Tier 3+."),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText("Underwriter Comments"));
    });

    // Now trigger 409 ERR_STALE_ANALYSIS
    decisionPostMode = "stale_409";
    await user.click(screen.getByRole("button", { name: "Record Final Decision" }));
    await user.click(screen.getByRole("button", { name: "Confirm Decision" }));

    expect(
      await screen.findByText("A newer submission superseded this run"),
    ).toBeInTheDocument();

    serverApp = {
      ...serverApp,
      current_analysis_run: {
        id: "run-v2-latest",
        status: AnalysisRunStatus.AWAITING_DECISION,
        risk_tier: 2,
      },
    };
    await user.click(screen.getByRole("button", { name: "Reload Latest Review Package" }));
    await waitFor(() => {
      expect(screen.getByText(/Run run-v2-l/)).toBeInTheDocument();
    });

    // Now test 202 accepted followed by superseded PROCESSING race on poll
    decisionPostMode = "race_processing";
    await user.click(screen.getByRole("radio", { name: /Approve/i }));
    await user.click(screen.getByRole("button", { name: "Record Final Decision" }));
    await user.click(screen.getByRole("button", { name: "Confirm Decision" }));

    expect(
      await screen.findByText(
        /A newer submission arrived and superseded this analysis before the decision finalized\./i,
        {},
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
  });

  it("renders Credit Memo safely with react-markdown + GFM table, neutralizes XSS, and triggers print", async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    setMockUrl("/applications/app-f09/review?tab=memo");

    const { container } = renderWithQuery(<CockpitShell applicationId="app-f09" />);

    expect(await screen.findByText("Credit Review Memo")).toBeInTheDocument();
    expect(await screen.findByText("sha256:a1b2c3d4e5f6")).toBeInTheDocument();
    expect(screen.getByText("Draft v1")).toBeInTheDocument();
    expect(screen.getByText("₹3,12,450.00")).toBeInTheDocument();

    // Raw HTML tags inside Markdown must NEVER execute or render raw <img>/<script> nodes (FR-14)
    const memoArticle = container.querySelector('article[aria-label="Credit memo document"]');
    expect(memoArticle).not.toBeNull();
    expect(memoArticle?.querySelector("img")).toBeNull();
    expect(memoArticle?.querySelector("script")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Print / Export PDF" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });
});
