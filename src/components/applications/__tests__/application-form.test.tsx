import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { Suspense, type ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

import { ApplicationDetailView } from "@/components/applications/application-detail-view";
import { ApplicationForm } from "@/components/applications/application-form";
import {
  ApplicationStatus,
  DocumentType,
  ReviewerRole,
  type ApplicationView,
  type PolicyListItem,
  type ReviewerView,
} from "@/lib/types";

const INTAKE_USER: ReviewerView = {
  id: "11111111-1111-1111-1111-111111111111",
  display_name: "Arjun Intake",
  email: "intake@lender.test",
  role: ReviewerRole.INTAKE,
  is_active: true,
  created_at: "2026-12-01T00:00:00Z",
  last_used_at: null,
  deactivated_at: null,
};

const POLICIES: PolicyListItem[] = [
  {
    profile_key: "working_capital_small",
    version: "1.0.0",
    name: "Working Capital Small",
    ticket_size: { min: "200000.00", max: "5000000.00" },
    tenure_months: { min: 6, max: 36 },
    required_documents: [DocumentType.BANK_STATEMENT, DocumentType.GST_RETURN],
  },
];

let capturedCreateBody: Record<string, unknown> | null = null;
let capturedPatchBody: Record<string, unknown> | null = null;
let serverApp: ApplicationView = {
  id: "22222222-2222-2222-2222-222222222222",
  external_ref: "LOS-2026-0099",
  policy_profile_key: "working_capital_small",
  status: ApplicationStatus.DRAFT,
  business_name: "Mehta Metals",
  applicant_name: "Vikram Mehta",
  declared_pan: "ABCDE1234F",
  declared_gstin: "27ABCDE1234F1Z5",
  requested_amount: "500000.00",
  requested_tenure_months: 12,
  requested_interest_rate_annual: "0.150000",
  declared_monthly_revenue: "400000.00",
  declared_annual_turnover: "4800000.00",
  declared_existing_emi_total: "10000.00",
  loan_purpose: "Inventory",
  created_by: INTAKE_USER.id,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  submitted_at: null,
  decided_at: null,
  latest_submission: null,
  current_analysis_run: null,
  decision: null,
};

let nextPostMode: "ok" | "ticket_range" | "duplicate_ref" = "ok";

const server = setupServer(
  http.get("/api/auth/session", () =>
    HttpResponse.json({ authenticated: true, reviewer: INTAKE_USER }),
  ),
  http.get("/api/proxy/policies", () => HttpResponse.json({ items: POLICIES })),
  http.post("/api/proxy/applications", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    capturedCreateBody = body;
    if (nextPostMode === "ticket_range") {
      return HttpResponse.json(
        {
          error: {
            code: "ERR_TICKET_OUT_OF_RANGE",
            message: "Requested amount exceeds policy range [200000.00, 5000000.00].",
            request_id: "req-1",
            details: { field: "requested_amount" },
          },
        },
        { status: 422 },
      );
    }
    if (nextPostMode === "duplicate_ref") {
      return HttpResponse.json(
        {
          error: {
            code: "ERR_DUPLICATE_EXTERNAL_REF",
            message: "external_ref already exists.",
            request_id: "req-2",
            details: { external_ref: body.external_ref },
          },
        },
        { status: 409 },
      );
    }
    return HttpResponse.json({ ...serverApp, id: "new-app-uuid", ...body }, { status: 201 });
  }),
  http.get("/api/proxy/applications/:id", () => HttpResponse.json(serverApp)),
  http.get("/api/proxy/applications/:id/submissions", () => HttpResponse.json([])),
  http.patch("/api/proxy/applications/:id", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    capturedPatchBody = body;
    serverApp = { ...serverApp, ...body };
    return HttpResponse.json(serverApp);
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  pushMock.mockReset();
  capturedCreateBody = null;
  capturedPatchBody = null;
  nextPostMode = "ok";
  serverApp = { ...serverApp, status: ApplicationStatus.DRAFT, requested_amount: "500000.00" };
});
afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Suspense fallback={<span>Loading test...</span>}>{ui}</Suspense>
    </QueryClientProvider>,
  );
}

describe("ApplicationForm & Draft Editor (FE-05)", () => {
  it("creates application with string decimals, shows live policy bounds, and routes to /submit", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ApplicationForm mode="create" />);

    expect(await screen.findByText("Working Capital Small")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/External LOS Reference/i), "LOS-NEW-01");
    await user.type(screen.getByLabelText(/Business Legal Name/i), "Shree Ganesh Traders");
    await user.type(screen.getByLabelText(/Primary Applicant/i), "Rohan Sharma");
    await user.type(screen.getByLabelText(/Declared PAN/i), "abcde1234f");
    await user.type(screen.getByLabelText(/Declared GSTIN/i), "27abcde1234f1z5");
    await user.type(screen.getByLabelText(/Requested Loan Amount/i), "1500000.00");
    await user.type(screen.getByLabelText(/Requested Tenure/i), "24");
    await user.type(screen.getByLabelText(/Declared Monthly Revenue/i), "500000.00");

    expect(screen.getByText("₹15,00,000.00")).toBeInTheDocument();
    expect(screen.getAllByText("Within Range")).toHaveLength(2);
    expect(screen.getByText("Matched")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Create & Proceed to Upload/i }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith("/applications/new-app-uuid/submit"),
    );

    expect(capturedCreateBody?.requested_amount).toBe("1500000.00");
    expect(typeof capturedCreateBody?.requested_amount).toBe("string");
    expect(capturedCreateBody?.declared_pan).toBe("ABCDE1234F");
    expect(capturedCreateBody?.requested_interest_rate_annual).toBeNull();
  });

  it("binds ERR_TICKET_OUT_OF_RANGE and ERR_DUPLICATE_EXTERNAL_REF onto exact inputs", async () => {
    const user = userEvent.setup();
    nextPostMode = "ticket_range";
    renderWithQuery(<ApplicationForm mode="create" />);

    expect(await screen.findByText("Working Capital Small")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/External LOS Reference/i), "LOS-DUP-1");
    await user.type(screen.getByLabelText(/Business Legal Name/i), "Test Co");
    await user.type(screen.getByLabelText(/Primary Applicant/i), "Owner");
    await user.type(screen.getByLabelText(/Requested Loan Amount/i), "9000000.00");
    await user.type(screen.getByLabelText(/Requested Tenure/i), "24");
    await user.type(screen.getByLabelText(/Declared Monthly Revenue/i), "400000.00");

    await user.click(screen.getByRole("button", { name: /Create & Proceed to Upload/i }));
    expect(
      await screen.findByText(/Requested amount exceeds policy range/i),
    ).toBeInTheDocument();

    nextPostMode = "duplicate_ref";
    await user.click(screen.getByRole("button", { name: /Create & Proceed to Upload/i }));
    expect(await screen.findByText(/external_ref already exists/i)).toBeInTheDocument();
  });

  it("edits DRAFT application via minimal PATCH and locks editor outside DRAFT", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ApplicationDetailView applicationId={serverApp.id} />);

    const editBtn = await screen.findByRole("button", { name: /Edit Draft/i });
    await user.click(editBtn);

    const amountInput = await screen.findByLabelText(/Requested Loan Amount/i);
    await user.clear(amountInput);
    await user.type(amountInput, "750000.00");
    await user.click(screen.getByRole("button", { name: /Save Draft Changes/i }));

    await waitFor(() => expect(capturedPatchBody).toEqual({ requested_amount: "750000.00" }));
    expect(await screen.findByText("₹7,50,000.00 · 12m")).toBeInTheDocument();

    // Non-DRAFT freezes editing
    cleanup();
    serverApp = { ...serverApp, status: ApplicationStatus.SUBMITTED };
    renderWithQuery(<ApplicationDetailView applicationId={serverApp.id} />);
    expect(
      await screen.findByText(/Declared figures are frozen outside DRAFT/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit Draft/i })).not.toBeInTheDocument();
  });
});
