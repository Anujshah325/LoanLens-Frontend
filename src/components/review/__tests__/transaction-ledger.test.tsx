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
  ReviewerRole,
  Severity,
  SubmissionStatus,
  TextMethod,
  TxnCategory,
  TxnDirection,
  type ApplicationView,
  type ManifestView,
  type PageEvidenceView,
  type PolicyDetailView,
  type ReviewPackageView,
  type ReviewerView,
  type TransactionView,
} from "@/lib/types";

const navListeners = new Set<() => void>();
let mockPathname = "/applications/app-f08/review";
let mockSearch = "tab=transactions";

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

const PAGE_1_TXNS: TransactionView[] = [
  {
    id: "txn-open",
    page_number: 6,
    txn_date: "2026-08-01",
    value_date: "2026-08-01",
    narration: "OPENING BALANCE BROUGHT FORWARD <img src=x onerror=alert(1)>",
    reference: null,
    direction: TxnDirection.CREDIT,
    amount: "125000.00",
    balance: "125000.00",
    balance_check_ok: null,
    rule_tags: ["NEFT"],
    category: TxnCategory.OPERATING_REVENUE,
    confidence: "0.94",
    method: ClassificationMethod.RULE,
  },
  {
    id: "txn-fail",
    page_number: 7,
    txn_date: "2026-08-05",
    narration: "ECS/NACH EMI BAJAJ FINANCE LIMITED INSTALLMENT DEBIT AUTOPAY",
    reference: "UTR998877",
    direction: TxnDirection.DEBIT,
    amount: "35000.00",
    balance: "90000.00",
    balance_check_ok: false,
    rule_tags: ["NACH_ECS", "LOAN_HINT"],
    category: TxnCategory.EMI_REPAYMENT,
    confidence: "0.91",
    method: ClassificationMethod.RULE,
  },
  {
    id: "txn-unclassified",
    page_number: 8,
    txn_date: "2026-08-12",
    narration:
      "UPI/CR/42289102/UNKNOWN PARTY SETTLEMENT TRANSFER FOR SPECIAL CONSIGNMENT BATCH NUMBER ONE HUNDRED AND TWENTY THREE",
    reference: null,
    direction: TxnDirection.CREDIT,
    amount: "45000.00",
    balance: "135000.00",
    balance_check_ok: true,
    rule_tags: ["UPI"],
    category: TxnCategory.UNCLASSIFIED,
    confidence: "0.42",
    method: ClassificationMethod.LLM,
  },
  {
    id: "txn-owner",
    page_number: 9,
    txn_date: "2026-08-15",
    narration: "PROPRIETOR CAPITAL INFUSION OWN A/C TRANSFER",
    reference: null,
    direction: TxnDirection.CREDIT,
    amount: "200000.00",
    balance: "335000.00",
    balance_check_ok: true,
    rule_tags: ["SELF_HINT"],
    category: TxnCategory.OWNER_CAPITAL,
    confidence: "0.89",
    method: ClassificationMethod.RULE,
  },
];

const PAGE_2_TXNS: TransactionView[] = [
  {
    id: "txn-bounce",
    page_number: 10,
    txn_date: "2026-08-22",
    narration: "CHQ RET INSUFFICIENT FUNDS BOUNCE CHARGE",
    reference: "CHQ4421",
    direction: TxnDirection.DEBIT,
    amount: "590.00",
    balance: "334410.00",
    balance_check_ok: true,
    rule_tags: ["BOUNCE_PATTERN", "BOUNCE_CHARGE"],
    category: TxnCategory.BOUNCE_RETURN,
    confidence: "0.98",
    method: ClassificationMethod.RULE,
  },
];

const MANIFEST_FIXTURE: ManifestView = {
  entries: [
    {
      document_id: "doc-1",
      file_id: "file-1",
      source_filename: "sbi_statement.pdf",
      doc_type: DocumentType.BANK_STATEMENT,
      page_start: 1,
      page_end: 12,
      text_method: TextMethod.PDF_TEXT,
      extraction_status: ExtractionStatus.EXTRACTED,
      confidence: "0.97",
    },
  ],
  documents: [],
  missing_required_documents: [],
  unknown_page_numbers: [],
  image_only_page_numbers: [],
  duplicate_files: [],
};

const APPLICATION_FIXTURE: ApplicationView = {
  id: "app-f08",
  external_ref: "LOS-2026-0808",
  policy_profile_key: "working_capital_small",
  status: ApplicationStatus.IN_REVIEW,
  business_name: "Godavari Agro Traders",
  applicant_name: "Suresh Rao",
  declared_pan: "ABCDE1234F",
  declared_gstin: "27ABCDE1234F1Z5",
  requested_amount: "1000000.00",
  requested_tenure_months: 24,
  requested_interest_rate_annual: "0.16",
  declared_monthly_revenue: "400000.00",
  declared_annual_turnover: "4800000.00",
  declared_existing_emi_total: "35000.00",
  loan_purpose: "Working capital",
  created_by: "intake-1",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T10:00:00Z",
  submitted_at: "2026-12-01T10:05:00Z",
  decided_at: null,
  latest_submission: {
    id: "sub-f08",
    version_no: 1,
    status: SubmissionStatus.PROCESSED,
    page_count: 12,
  },
  current_analysis_run: {
    id: "run-f08",
    status: AnalysisRunStatus.AWAITING_DECISION,
    risk_tier: 2,
  },
  decision: null,
};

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

const REVIEW_FIXTURE: ReviewPackageView = {
  application: APPLICATION_FIXTURE,
  analysis_run: {
    id: "run-f08",
    status: AnalysisRunStatus.AWAITING_DECISION,
    policy_profile_key: "working_capital_small",
    policy_version: "1.0.0",
    llm_provider: "google",
    llm_model: "gemini-2.5-flash",
    prompt_versions: {},
  },
  risk_tier: 2,
  tier_reasons: [{ source: "RULE", ref: "R_FOIR_LIMIT", tier: 2 }],
  comments_required: false,
  manifest: MANIFEST_FIXTURE,
  key_metrics: {
    verified_monthly_revenue: "390000.00",
    detected_emi_total: "35000.00",
    proposed_emi: "48900.00",
    foir_ratio: "0.42",
    bounce_count: "1",
    negative_balance_days: "0",
    cash_deposit_ratio: "0.05",
  },
  findings: [],
  memo_draft_markdown: "",
};

const capturedTxnQueries: string[] = [];
let returnEmptyLedger = false;

const server = setupServer(
  http.get("/api/auth/session", () => {
    const reviewer: ReviewerView = {
      id: "uw-f08",
      display_name: "Ananya Underwriter",
      email: "ananya@lender.test",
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
  http.get("/api/proxy/applications/:id/transactions", ({ request }) => {
    const url = new URL(request.url);
    capturedTxnQueries.push(url.search);

    if (returnEmptyLedger) {
      return HttpResponse.json({ items: [], next_cursor: null });
    }

    const cursor = url.searchParams.get("cursor");
    const category = url.searchParams.get("category");
    const direction = url.searchParams.get("direction");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");

    if (cursor === "page-2") {
      const filtered2 = PAGE_2_TXNS.filter(
        (t) =>
          (!category || t.category === category) &&
          (!direction || t.direction === direction) &&
          (!from || t.txn_date >= from) &&
          (!to || t.txn_date <= to),
      );
      return HttpResponse.json({ items: filtered2, next_cursor: null });
    }

    const combined = [...PAGE_1_TXNS];
    const filtered1 = combined.filter(
      (t) =>
        (!category || t.category === category) &&
        (!direction || t.direction === direction) &&
        (!from || t.txn_date >= from) &&
        (!to || t.txn_date <= to),
    );
    const hasFilter = Boolean(category || direction || from || to);
    return HttpResponse.json({
      items: filtered1,
      next_cursor: hasFilter ? null : "page-2",
    });
  }),
  http.get("/api/proxy/applications/:id/pages/:page", ({ params }) => {
    const pageNum = Number(params.page);
    const payload: PageEvidenceView = {
      submission_id: "sub-f08",
      page_number: pageNum,
      file_id: "file-1",
      source_filename: "sbi_statement.pdf",
      page_in_file: pageNum,
      page_text: `SBI Page ${pageNum}: ECS/NACH EMI BAJAJ FINANCE 35,000.00`,
      text_method: TextMethod.PDF_TEXT,
      vision_confidence: null,
      detected_type: DocumentType.BANK_STATEMENT,
      confidence: "0.97",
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
  capturedTxnQueries.length = 0;
  returnEmptyLedger = false;
  setMockUrl("/applications/app-f08/review?tab=transactions");
});

afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Bank Transactions Ledger Explorer (FE-09)", () => {
  it("renders INR Debit/Credit placement, balance check indicators, escaped HTML narrations, and cursor pagination", async () => {
    const user = userEvent.setup();
    const { container } = renderWithQuery(<CockpitShell applicationId="app-f08" />);

    expect(
      await screen.findByText(/Classified Bank Transactions \(4 loaded\)/i),
    ).toBeInTheDocument();

    // First row (CREDIT OPERATING_REVENUE, balance_check_ok: null -> Opening / N/A, escaped HTML)
    const openRow = container.querySelector('tr[data-txn-id="txn-open"]') as HTMLElement;
    expect(openRow).not.toBeNull();
    expect(within(openRow).getByText("₹1,25,000.00", { selector: ".text-emerald-800" })).toBeInTheDocument();
    expect(within(openRow).getByText("Opening / N/A")).toBeInTheDocument();
    expect(openRow.textContent).toContain("<img src=x onerror=alert(1)>");
    expect(openRow.querySelector("img")).toBeNull();

    // Second row (DEBIT EMI_REPAYMENT, balance_check_ok: false -> neutral warning)
    const failRow = container.querySelector('tr[data-txn-id="txn-fail"]') as HTMLElement;
    expect(within(failRow).getByText("₹35,000.00")).toBeInTheDocument();
    expect(within(failRow).getByLabelText("Running balance check failed on this row")).toBeInTheDocument();
    expect(within(failRow).getByText("NACH_ECS")).toBeInTheDocument();

    // Expand long narration on third row
    await user.click(screen.getByRole("button", { name: "Expand" }));
    expect(screen.getByText(/SPECIAL CONSIGNMENT BATCH NUMBER ONE HUNDRED AND TWENTY THREE/)).toBeInTheDocument();

    // Load cursor page 2
    await user.click(screen.getByRole("button", { name: "Load More Transactions" }));
    expect(
      await screen.findByText(/Classified Bank Transactions \(5 loaded\)/i),
    ).toBeInTheDocument();
    expect(capturedTxnQueries.some((q) => q.includes("cursor=page-2"))).toBe(true);
    expect(screen.getByText("BOUNCE_CHARGE")).toBeInTheDocument();
  });

  it("sends category, direction, and date query params and jumps to Evidence Drawer on [p.7]", async () => {
    const user = userEvent.setup();
    const { container } = renderWithQuery(<CockpitShell applicationId="app-f08" />);

    expect(await screen.findByText(/Classified Bank Transactions \(4 loaded\)/i)).toBeInTheDocument();

    // Click p.7 citation button -> opens Evidence Drawer for page 7
    await user.click(screen.getByRole("button", { name: /\[p\.7\]/ }));
    expect(await screen.findByText("Page 7")).toBeInTheDocument();
    expect(screen.getByText(/SBI Page 7: ECS\/NACH EMI BAJAJ FINANCE/)).toBeInTheDocument();
    expect(mockSearch).toContain("page=7");

    // Quick preset Unclassified Only sends category=UNCLASSIFIED
    await user.click(screen.getByRole("button", { name: "Unclassified Only" }));
    await waitFor(() => {
      expect(capturedTxnQueries.some((q) => q.includes("category=UNCLASSIFIED"))).toBe(true);
    });

    // Quick preset Owner Capital / Self Transfers filters without invalid comma query
    await user.click(screen.getByRole("button", { name: "Owner Capital / Self Transfers" }));
    await waitFor(() => {
      const table = container.querySelector("table") as HTMLElement;
      expect(table).not.toBeNull();
      expect(within(table).getByText(/PROPRIETOR CAPITAL INFUSION/)).toBeInTheDocument();
      expect(within(table).queryByText(/ECS\/NACH EMI BAJAJ/)).not.toBeInTheDocument();
    });

    // Reset + filter Direction + Date range
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.selectOptions(screen.getByLabelText("Direction"), TxnDirection.DEBIT);
    await user.type(screen.getByLabelText("From Date"), "2026-08-01");
    await user.type(screen.getByLabelText("To Date"), "2026-08-31");

    await waitFor(() => {
      expect(
        capturedTxnQueries.some(
          (q) =>
            q.includes("direction=DEBIT") &&
            q.includes("from=2026-08-01") &&
            q.includes("to=2026-08-31"),
        ),
      ).toBe(true);
    });
  });

  it("renders empty-ledger manifest CTA cleanly when no transactions exist", async () => {
    const user = userEvent.setup();
    returnEmptyLedger = true;
    renderWithQuery(<CockpitShell applicationId="app-f08" />);

    expect(
      await screen.findByText("No bank transactions extracted for this analysis run."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Inspect Document Manifest" }));
    await waitFor(() => {
      expect(mockSearch).toContain("tab=manifest");
    });
  });
});
