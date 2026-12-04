import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { useSyncExternalStore, type ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import AuditPage from "@/app/(workbench)/audit/page";
import { CockpitShell } from "@/components/review/cockpit-shell";
import {
  AnalysisRunStatus,
  ApplicationStatus,
  DocumentType,
  ReviewerRole,
  Severity,
  SubmissionStatus,
  type ApplicationAuditResponse,
  type ApplicationAuditVerifyResponse,
  type ApplicationView,
  type AuditChainVerifyResponse,
  type AuditEventView,
  type ManifestView,
  type PolicyDetailView,
  type ReviewPackageView,
  type ReviewerView,
} from "@/lib/types";

const navListeners = new Set<() => void>();
let mockPathname = "/applications/app-f10/review";
let mockSearch = "tab=audit";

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

const AUDIT_EVENTS: AuditEventView[] = [
  {
    seq: 1,
    event_id: "evt-1",
    event_type: "APPLICATION_CREATED",
    application_id: "app-f10",
    analysis_run_id: null,
    actor_type: "REVIEWER",
    actor_id: "intake-user-1",
    payload: { external_ref: "LOS-2026-1010", declared_monthly_revenue: "500000.00" },
    payload_hash: "1111111111111111111111111111111111111111111111111111111111111111",
    prev_hash: "0".repeat(64),
    self_hash: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    occurred_at: "2026-12-03T10:00:00Z",
  },
  {
    seq: 2,
    event_id: "evt-2",
    event_type: "SUBMISSION_RECEIVED",
    application_id: "app-f10",
    analysis_run_id: null,
    actor_type: "SYSTEM",
    actor_id: "system:ingestion",
    payload: { submission_id: "sub-1", set_checksum: "deadbeef9999" },
    payload_hash: "2222222222222222222222222222222222222222222222222222222222222222",
    prev_hash: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    self_hash: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    occurred_at: "2026-12-03T10:05:00Z",
  },
  {
    seq: 3,
    event_id: "evt-3",
    event_type: "DECISION_RECORDED",
    application_id: "app-f10",
    analysis_run_id: "run-f10",
    actor_type: "REVIEWER",
    actor_id: "uw-f10-1",
    payload: { comments_hash: "cafebabe0000", memo_hash: "fedcba987654" },
    payload_hash: "3333333333333333333333333333333333333333333333333333333333333333",
    prev_hash: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    self_hash: "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    occurred_at: "2026-12-03T11:00:00Z",
  },
];

const MANIFEST_FIXTURE: ManifestView = {
  entries: [],
  documents: [],
  missing_required_documents: [],
  unknown_page_numbers: [],
  image_only_page_numbers: [],
  duplicate_files: [],
};

const APP_FIXTURE: ApplicationView = {
  id: "app-f10",
  external_ref: "LOS-2026-1010",
  policy_profile_key: "working_capital_small",
  status: ApplicationStatus.REFERRED_FOR_SANCTION,
  business_name: "Kaveri Spices Pvt Ltd",
  applicant_name: "Meena Nair",
  declared_pan: "ABCDE1234F",
  declared_gstin: "27ABCDE1234F1Z5",
  requested_amount: "800000.00",
  requested_tenure_months: 18,
  requested_interest_rate_annual: "0.15",
  declared_monthly_revenue: "500000.00",
  declared_annual_turnover: "6000000.00",
  declared_existing_emi_total: "20000.00",
  loan_purpose: "Working capital",
  created_by: "intake-user-1",
  created_at: "2026-12-03T10:00:00Z",
  updated_at: "2026-12-03T11:00:00Z",
  submitted_at: "2026-12-03T10:05:00Z",
  decided_at: "2026-12-03T11:00:00Z",
  latest_submission: {
    id: "sub-1",
    version_no: 1,
    status: SubmissionStatus.PROCESSED,
    page_count: 10,
  },
  current_analysis_run: {
    id: "run-f10",
    status: AnalysisRunStatus.COMPLETED,
    risk_tier: 1,
  },
  decision: {
    decision: "APPROVED",
    reviewer_id: "uw-f10-1",
    decided_at: "2026-12-03T11:00:00Z",
    comments: "Clean financials.",
  },
};

const POLICY_FIXTURE: PolicyDetailView = {
  profile_key: "working_capital_small",
  version: "1.0.0",
  is_active: true,
  content_hash: "112233445566",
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

const REVIEW_FIXTURE: ReviewPackageView = {
  application: APP_FIXTURE,
  analysis_run: {
    id: "run-f10",
    status: AnalysisRunStatus.COMPLETED,
    policy_profile_key: "working_capital_small",
    policy_version: "1.0.0",
    llm_provider: "google",
    llm_model: "gemini-2.5-flash",
    prompt_versions: {},
  },
  risk_tier: 1,
  tier_reasons: [],
  comments_required: false,
  manifest: MANIFEST_FIXTURE,
  key_metrics: {
    verified_monthly_revenue: "520000.00",
    detected_emi_total: "20000.00",
    proposed_emi: "45000.00",
    foir_ratio: "0.35",
    bounce_count: "0",
    negative_balance_days: "0",
    cash_deposit_ratio: "0.02",
  },
  findings: [],
  memo_draft_markdown: "# Memo",
};

let activeRole: ReviewerRole = ReviewerRole.UNDERWRITER;
let appVerifyMode: "intact" | "rate_limited" = "intact";
let globalVerifyMode: "intact" | "broken" = "intact";
const capturedGlobalVerifyQueries: string[] = [];

const server = setupServer(
  http.get("/api/auth/session", () => {
    const reviewer: ReviewerView = {
      id: "uw-f10-1",
      display_name: "Asha Auditor",
      email: "asha@lender.test",
      role: activeRole,
      is_active: true,
      created_at: "2026-12-01T00:00:00Z",
      last_used_at: null,
      deactivated_at: null,
    };
    return HttpResponse.json({ authenticated: true, reviewer });
  }),
  http.get("/api/proxy/policies/:key", () => HttpResponse.json(POLICY_FIXTURE)),
  http.get("/api/proxy/applications/:id", () => HttpResponse.json(APP_FIXTURE)),
  http.get("/api/proxy/applications/:id/review", () => HttpResponse.json(REVIEW_FIXTURE)),
  http.get("/api/proxy/applications/:id/metrics", () => HttpResponse.json({ metrics: [] })),
  http.get("/api/proxy/applications/:id/manifest", () => HttpResponse.json(MANIFEST_FIXTURE)),
  http.get("/api/proxy/applications/:id/audit", () => {
    const payload: ApplicationAuditResponse = {
      application_id: "app-f10",
      events: AUDIT_EVENTS,
    };
    return HttpResponse.json(payload);
  }),
  http.get("/api/proxy/applications/:id/audit/verify", () => {
    if (appVerifyMode === "rate_limited") {
      return HttpResponse.json(
        { error: { code: "ERR_RATE_LIMITED", message: "Too many verification calls" } },
        { status: 429 },
      );
    }
    const payload: ApplicationAuditVerifyResponse = {
      application_id: "app-f10",
      chain_intact: true,
      events_checked: 3,
      first_broken_seq: null,
      problems: [],
      events: AUDIT_EVENTS,
    };
    return HttpResponse.json(payload);
  }),
  http.get("/api/proxy/audit/verify", ({ request }) => {
    const url = new URL(request.url);
    capturedGlobalVerifyQueries.push(url.search);
    if (globalVerifyMode === "broken") {
      const broken: AuditChainVerifyResponse = {
        chain_intact: false,
        events_checked: 50,
        first_broken_seq: 42,
        problems: [
          { seq: 42, problem: "PAYLOAD_HASH_MISMATCH" },
          { seq: 43, problem: "PREV_LINK_MISMATCH" },
        ],
      };
      return HttpResponse.json(broken);
    }
    const intact: AuditChainVerifyResponse = {
      chain_intact: true,
      events_checked: 50,
      first_broken_seq: null,
      problems: [],
    };
    return HttpResponse.json(intact);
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
  appVerifyMode = "intact";
  globalVerifyMode = "intact";
  capturedGlobalVerifyQueries.length = 0;
  setMockUrl("/applications/app-f10/review?tab=audit");
});

afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Audit Timeline & Cryptographic Verifier (FE-11)", () => {
  it("renders application timeline, expands payload JSON, verifies chain, and retains result on 429 rate limit", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CockpitShell applicationId="app-f10" />);

    expect(
      await screen.findByText("Append-Only Audit Timeline (3)"),
    ).toBeInTheDocument();
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("APPLICATION_CREATED")).toBeInTheDocument();
    expect(screen.getByText("DECISION_RECORDED")).toBeInTheDocument();
    expect(screen.getByText("prev:GENESIS(0000)")).toBeInTheDocument();

    // Expand JSON payload of sequence #3
    const payloadButtons = screen.getAllByRole("button", { name: /Inspect Event Payload/i });
    await user.click(payloadButtons[2]!);
    expect(screen.getByText(/"comments_hash": "cafebabe0000"/)).toBeInTheDocument();

    // Verify hash chain -> intact Emerald banner
    await user.click(screen.getByRole("button", { name: "Verify Hash Chain" }));
    expect(
      await screen.findByText(/Cryptographic Chain Intact — Verified 3 consecutive events/i),
    ).toBeInTheDocument();

    // Subsequent rate-limited (429) check keeps previous intact banner visible while showing alert
    appVerifyMode = "rate_limited";
    await user.click(screen.getByRole("button", { name: "Verify Hash Chain" }));
    expect(
      await screen.findByText(/Rate limit reached \(max 10 verifications\/minute\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Cryptographic Chain Intact — Verified 3 consecutive events/i),
    ).toBeInTheDocument();
  });

  it("validates from_seq <= to_seq client-side, displays broken chain problems at #42, and guards INTAKE on /audit", async () => {
    const user = userEvent.setup();
    setMockUrl("/audit");

    renderWithQuery(<AuditPage />);
    expect(
      await screen.findByText("Audit Chain Verification Console"),
    ).toBeInTheDocument();

    const fromInput = screen.getByLabelText("From Seq (default 1)");
    const toInput = screen.getByLabelText("To Seq (optional)");

    await user.clear(fromInput);
    await user.type(fromInput, "50");
    await user.type(toInput, "10");
    await user.click(screen.getByRole("button", { name: "Verify Hash Chain" }));

    expect(
      screen.getByText("from_seq must be less than or equal to to_seq."),
    ).toBeInTheDocument();
    expect(capturedGlobalVerifyQueries).toHaveLength(0);

    // Fix range and simulate tampered chain at #42
    globalVerifyMode = "broken";
    await user.clear(fromInput);
    await user.type(fromInput, "1");
    await user.clear(toInput);
    await user.type(toInput, "50");
    await user.click(screen.getByRole("button", { name: "Verify Hash Chain" }));

    expect(
      await screen.findByText("Chain Integrity Alert — First broken sequence: #42"),
    ).toBeInTheDocument();
    expect(screen.getByText("PAYLOAD_HASH_MISMATCH")).toBeInTheDocument();
    expect(screen.getByText("PREV_LINK_MISMATCH")).toBeInTheDocument();
    expect(capturedGlobalVerifyQueries[0]).toBe("?from_seq=1&to_seq=50");

    // INTAKE role blocked by RoleGuard
    activeRole = ReviewerRole.INTAKE;
    const client2 = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client2}>
        <AuditPage />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Access Restricted")).toBeInTheDocument();
  });
});
