import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { ApplicationsWorkqueue } from "@/components/applications/applications-workqueue";
import {
  AnalysisRunStatus,
  ApplicationStatus,
  DocumentType,
  ReviewerRole,
  SubmissionStatus,
  type ApplicationView,
  type PolicyListItem,
  type ReviewerView,
} from "@/lib/types";

function makeApp(overrides: Partial<ApplicationView> = {}): ApplicationView {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    external_ref: "LOS-2026-001",
    policy_profile_key: "working_capital_small",
    status: ApplicationStatus.IN_REVIEW,
    business_name: "Alpha Castings",
    applicant_name: "Asha Proprietor",
    declared_pan: "ABCDE1234F",
    declared_gstin: "27ABCDE1234F1Z5",
    requested_amount: "1500000.00",
    requested_tenure_months: 24,
    requested_interest_rate_annual: "0.165000",
    declared_monthly_revenue: "500000.00",
    declared_annual_turnover: "6000000.00",
    declared_existing_emi_total: "25000.00",
    loan_purpose: "Working capital",
    created_by: "99999999-9999-9999-9999-999999999999",
    created_at: "2026-12-02T10:00:00Z",
    updated_at: "2026-12-02T10:00:00Z",
    submitted_at: "2026-12-02T10:05:00Z",
    decided_at: null,
    latest_submission: {
      id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      version_no: 1,
      status: SubmissionStatus.PROCESSED,
      page_count: 14,
    },
    current_analysis_run: {
      id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      status: AnalysisRunStatus.AWAITING_DECISION,
      risk_tier: 4,
    },
    decision: null,
    ...overrides,
  };
}

let activeRole: ReviewerRole = ReviewerRole.UNDERWRITER;
const capturedQueries: string[] = [];

const POLICIES: PolicyListItem[] = [
  {
    profile_key: "working_capital_small",
    version: "1.0.0",
    name: "Working Capital Small",
    ticket_size: { min: "200000.00", max: "5000000.00" },
    tenure_months: { min: 6, max: 36 },
    required_documents: [DocumentType.BANK_STATEMENT],
  },
];

const APP_T4_OLDEST = makeApp({
  id: "00000000-0000-0000-0000-000000000001",
  external_ref: "LOS-T4-OLD",
  business_name: "Alpha High Risk Textiles",
  current_analysis_run: {
    id: "r1",
    status: AnalysisRunStatus.AWAITING_DECISION,
    risk_tier: 4,
  },
});

const APP_T2_NEWER = makeApp({
  id: "00000000-0000-0000-0000-000000000002",
  external_ref: "LOS-T2-NEW",
  business_name: "Beta Precision Gears",
  requested_amount: "850000.00",
  current_analysis_run: {
    id: "r2",
    status: AnalysisRunStatus.AWAITING_DECISION,
    risk_tier: 2,
  },
});

const APP_PAGE_2 = makeApp({
  id: "00000000-0000-0000-0000-000000000003",
  external_ref: "LOS-T1-P2",
  business_name: "Gamma Logistics",
  current_analysis_run: {
    id: "r3",
    status: AnalysisRunStatus.AWAITING_DECISION,
    risk_tier: 1,
  },
});

let failedRetried = false;

const server = setupServer(
  http.get("/api/auth/session", () => {
    const reviewer: ReviewerView = {
      id: "99999999-9999-9999-9999-999999999999",
      display_name: "Operator",
      email: "op@lender.test",
      role: activeRole,
      is_active: true,
      created_at: "2026-12-01T00:00:00Z",
      last_used_at: null,
      deactivated_at: null,
    };
    return HttpResponse.json({ authenticated: true, reviewer });
  }),
  http.get("/api/proxy/policies", () => HttpResponse.json({ items: POLICIES })),
  http.get("/api/proxy/applications", ({ request }) => {
    const url = new URL(request.url);
    capturedQueries.push(url.search);
    const status = url.searchParams.get("status");
    const cursor = url.searchParams.get("cursor");
    const minTier = url.searchParams.get("min_tier");

    if (status === ApplicationStatus.IN_REVIEW) {
      if (cursor === "page-2") {
        return HttpResponse.json({ items: [APP_PAGE_2], next_cursor: null });
      }
      if (minTier === "3") {
        return HttpResponse.json({ items: [APP_T4_OLDEST], next_cursor: null });
      }
      return HttpResponse.json({
        items: [APP_T4_OLDEST, APP_T2_NEWER],
        next_cursor: "page-2",
      });
    }

    return HttpResponse.json({
      items: [
        makeApp({
          id: "00000000-0000-0000-0000-000000000010",
          business_name: "Draft Bakery",
          status: ApplicationStatus.DRAFT,
          current_analysis_run: null,
          latest_submission: null,
        }),
        makeApp({
          id: "00000000-0000-0000-0000-000000000011",
          business_name: "Failed Plastics",
          status: failedRetried ? ApplicationStatus.PROCESSING : ApplicationStatus.FAILED,
          current_analysis_run: null,
        }),
      ],
      next_cursor: null,
    });
  }),
  http.post("/api/proxy/applications/:id/retry", ({ params }) => {
    if (params.id === "00000000-0000-0000-0000-000000000011") {
      failedRetried = true;
      return HttpResponse.json(
        {
          status: "ACCEPTED",
          application_id: String(params.id),
          submission_id: "sub-1",
        },
        { status: 202 },
      );
    }
    return HttpResponse.json(
      { error: { code: "ERR_INVALID_STATE", message: "Not failed" } },
      { status: 409 },
    );
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  capturedQueries.length = 0;
  activeRole = ReviewerRole.UNDERWRITER;
  failedRetried = false;
});
afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("ApplicationsWorkqueue (FE-04)", () => {
  it("preserves IN_REVIEW tier priority order, filters by min_tier/profile, and loads next cursor", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ApplicationsWorkqueue mode="queue" />);

    expect(
      await screen.findByText("Priority Order: Risk Tier ↓ · Oldest ↑"),
    ).toBeInTheDocument();

    const rows = await screen.findAllByRole("row");
    // Header + 2 data rows; verify exact server priority order preserved
    expect(rows).toHaveLength(3);
    expect(within(rows[1]!).getByText("Alpha High Risk Textiles")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("₹15,00,000.00")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("Beta Precision Gears")).toBeInTheDocument();

    // Load cursor page 2
    await user.click(screen.getByRole("button", { name: "Load More" }));
    expect(await screen.findByText("Gamma Logistics")).toBeInTheDocument();

    // Filter by min_tier=3 and profile
    await user.selectOptions(screen.getByLabelText("Min Tier"), "3");
    await user.selectOptions(screen.getByLabelText("Policy"), "working_capital_small");
    await waitFor(() =>
      expect(
        capturedQueries.some(
          (q) =>
            q.includes("min_tier=3") &&
            q.includes("policy_profile_key=working_capital_small"),
        ),
      ).toBe(true),
    );
  });

  it("supports INTAKE directory scoping, hides Review buttons, and triggers Retry on FAILED rows", async () => {
    activeRole = ReviewerRole.INTAKE;
    const user = userEvent.setup();
    renderWithQuery(<ApplicationsWorkqueue mode="directory" />);

    expect(await screen.findByText("Scoped to your created applications")).toBeInTheDocument();
    expect(await screen.findByText("Draft Bakery")).toBeInTheDocument();
    expect(screen.getByText("Failed Plastics")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Review Case/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Live updates (4s)")).toBeInTheDocument();
    const retriedRow = screen.getByText("Failed Plastics").closest("tr")!;
    expect(within(retriedRow).getByText("Processing")).toBeInTheDocument();
  });
});
