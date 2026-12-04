import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import PoliciesPage from "@/app/(workbench)/policies/page";
import { PolicyDetailViewPanel } from "@/components/policies/policy-detail-view";
import {
  DocumentType,
  ReviewerRole,
  Severity,
  type PolicyDetailView,
  type PolicyListItem,
  type ReviewerView,
} from "@/lib/types";

const REVIEWER: ReviewerView = {
  id: "11111111-1111-1111-1111-111111111111",
  display_name: "Asha Analyst",
  email: "asha@lender.test",
  role: ReviewerRole.INTAKE,
  is_active: true,
  created_at: "2026-12-01T10:00:00Z",
  last_used_at: null,
  deactivated_at: null,
};

const POLICY_LIST: PolicyListItem[] = [
  {
    profile_key: "working_capital_small",
    version: "1.0.0",
    name: "Working capital — small ticket (EXAMPLE VALUES)",
    ticket_size: { min: "200000.00", max: "5000000.00" },
    tenure_months: { min: 6, max: 36 },
    required_documents: [
      DocumentType.BANK_STATEMENT,
      DocumentType.GST_RETURN,
      DocumentType.ITR,
    ],
  },
  {
    profile_key: "term_loan_mid",
    version: "1.0.0",
    name: "Term loan — mid ticket (EXAMPLE VALUES)",
    ticket_size: { min: "5000000.00", max: "20000000.00" },
    tenure_months: { min: 12, max: 60 },
    required_documents: [
      DocumentType.BANK_STATEMENT,
      DocumentType.GST_RETURN,
      DocumentType.ITR,
      DocumentType.FINANCIAL_STATEMENT,
      DocumentType.BUREAU_REPORT,
    ],
  },
];

const POLICY_DETAIL: PolicyDetailView = {
  profile_key: "term_loan_mid",
  version: "1.0.0",
  is_active: true,
  content_hash: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
  loaded_at: "2026-12-03T12:00:00Z",
  content: {
    profile_key: "term_loan_mid",
    version: "1.0.0",
    name: "Term loan — mid ticket (EXAMPLE VALUES)",
    description: "Example profile for larger term loans.",
    currency: "INR",
    ticket_size: { min: "5000000.00", max: "20000000.00" },
    tenure_months: { min: 12, max: 60 },
    default_interest_rate_annual: "0.155000",
    required_documents: [
      { type: DocumentType.BANK_STATEMENT, severity_if_missing: Severity.CRITICAL },
      { type: DocumentType.BUREAU_REPORT, severity_if_missing: Severity.HIGH },
    ],
    extraction: { balance_ok_min: "0.98", balance_ok_partial_min: "0.90" },
    metrics: { analysis_window_months: 12, count_cash_deposits_as_revenue: false },
    tolerances: { declared_revenue_pct: "15", emi_abs: "5000.00" },
    limits: { foir_max: "0.45", dscr_min: "1.25" },
    severity_overrides: { FND_BANK_HIGH_CASH_DEPOSITS: Severity.HIGH },
    ai_findings: { FND_AI_GOING_CONCERN: Severity.CRITICAL },
    tier_rules: [
      {
        id: "R_SERIOUS_DELINQUENCY_WITH_THIN_HISTORY",
        description: "Bureau overdue combined with short banking history",
        when: {
          all: [
            { metric: "bureau_max_dpd_12m", op: "gte", value: "30" },
            { metric: "window_months", op: "lt", value: "12" },
          ],
        },
        tier_floor: 4,
      },
    ],
    review: {
      comments_required_from_tier: 2,
      sla_hours_by_tier: { "1": 48, "2": 36, "3": 24, "4": 8 },
    },
  },
};

const server = setupServer(
  http.get("/api/auth/session", () =>
    HttpResponse.json({ authenticated: true, reviewer: REVIEWER }),
  ),
  http.get("/api/proxy/policies", () => HttpResponse.json({ items: POLICY_LIST })),
  http.get("/api/proxy/policies/:key", ({ params, request }) => {
    const key = String(params.key);
    const url = new URL(request.url);
    const version = url.searchParams.get("version");
    if (key === "unknown") {
      return HttpResponse.json(
        {
          error: {
            code: "ERR_NOT_FOUND",
            message: "Policy profile not found.",
            request_id: "r1",
            details: {},
          },
        },
        { status: 404 },
      );
    }
    return HttpResponse.json({
      ...POLICY_DETAIL,
      profile_key: key,
      version: version ?? POLICY_DETAIL.version,
      is_active: version ? false : true,
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Policy Profiles Explorer (FE-03)", () => {
  it("lists shipped profiles with Indian rupee ticket bounds and tenure ranges", async () => {
    renderWithQuery(<PoliciesPage />);

    expect(
      await screen.findByText("Working capital — small ticket (EXAMPLE VALUES)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Term loan — mid ticket (EXAMPLE VALUES)")).toBeInTheDocument();
    expect(screen.getByText(/₹2,00,000 – ₹50,00,000/)).toBeInTheDocument();
    expect(screen.getByText("6 – 36 months")).toBeInTheDocument();
  });

  it("renders policy details, limits, nested tier rules, and historic snapshot banner", async () => {
    renderWithQuery(<PolicyDetailViewPanel profileKey="term_loan_mid" version="0.9.0" />);

    expect(await screen.findByText("Historic Snapshot · v0.9.0")).toBeInTheDocument();
    expect(screen.getByText("sha256:abcdef123456")).toBeInTheDocument();
    expect(screen.getByText("45.0%")).toBeInTheDocument();
    expect(screen.getByText("No (Conservative)")).toBeInTheDocument();
    expect(screen.getByText("15.50%")).toBeInTheDocument();
    expect(
      screen.getByText("WHEN (bureau_max_dpd_12m ≥ 30 AND window_months < 12)"),
    ).toBeInTheDocument();
    expect(screen.getByText("Tier 4 · Critical")).toBeInTheDocument();
    expect(screen.getByText("8 hours")).toBeInTheDocument();
  });

  it("displays 404 ERR_NOT_FOUND recovery card for unknown profile keys", async () => {
    renderWithQuery(<PolicyDetailViewPanel profileKey="unknown" />);

    expect(await screen.findByText("Policy Profile Not Found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Back to Policy Profiles/i })).toHaveAttribute(
      "href",
      "/policies",
    );
  });
});
