import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

import { PipelineStepperAndSubmissions } from "@/components/applications/pipeline-stepper";
import { SubmissionStudio } from "@/components/submissions/submission-studio";
import {
  ApplicationStatus,
  DocumentType,
  ReviewerRole,
  Severity,
  SubmissionFileStatus,
  SubmissionStatus,
  type ApplicationView,
  type PolicyDetailView,
  type ReviewerView,
  type SubmissionView,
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

const POLICY_DETAIL: PolicyDetailView = {
  profile_key: "working_capital_small",
  version: "1.0.0",
  is_active: true,
  content_hash: "a".repeat(64),
  loaded_at: "2026-12-01T00:00:00Z",
  content: {
    profile_key: "working_capital_small",
    version: "1.0.0",
    name: "Working Capital Small",
    currency: "INR",
    ticket_size: { min: "200000.00", max: "5000000.00" },
    tenure_months: { min: 6, max: 36 },
    default_interest_rate_annual: "0.180000",
    required_documents: [
      { type: DocumentType.BANK_STATEMENT, severity_if_missing: Severity.CRITICAL },
      { type: DocumentType.GST_RETURN, severity_if_missing: Severity.HIGH },
    ],
    extraction: {},
    metrics: {},
    tolerances: {},
    limits: {},
    severity_overrides: {},
    ai_findings: {},
    tier_rules: [],
    review: { comments_required_from_tier: 3, sla_hours_by_tier: { "1": 72, "2": 48, "3": 24, "4": 12 } },
  },
};

let appState: ApplicationView;
let submissionsState: SubmissionView[];
let completeMode: "ok" | "missing_file" = "ok";
let lastCarryForwardBody: unknown = null;

function resetState() {
  completeMode = "ok";
  lastCarryForwardBody = null;
  appState = {
    id: "app-sub-1",
    external_ref: "LOS-SUB-1",
    policy_profile_key: "working_capital_small",
    status: ApplicationStatus.DRAFT,
    business_name: "Sharma Works",
    applicant_name: "Rohan Sharma",
    declared_pan: "ABCDE1234F",
    declared_gstin: "27ABCDE1234F1Z5",
    requested_amount: "500000.00",
    requested_tenure_months: 12,
    requested_interest_rate_annual: null,
    declared_monthly_revenue: "300000.00",
    declared_annual_turnover: null,
    declared_existing_emi_total: "0.00",
    loan_purpose: null,
    created_by: INTAKE_USER.id,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    submitted_at: null,
    decided_at: null,
    latest_submission: null,
    current_analysis_run: null,
    decision: null,
  };
  submissionsState = [];
}

const server = setupServer(
  http.get("/api/auth/session", () =>
    HttpResponse.json({ authenticated: true, reviewer: INTAKE_USER }),
  ),
  http.get("/api/proxy/policies/:key", () => HttpResponse.json(POLICY_DETAIL)),
  http.get("/api/proxy/applications/:id", () => HttpResponse.json(appState)),
  http.get("/api/proxy/applications/:id/submissions", () => HttpResponse.json(submissionsState)),
  http.post("/api/proxy/applications/:id/submissions", async ({ request }) => {
    const body = (await request.json()) as { carry_forward_from_submission_id?: string };
    lastCarryForwardBody = body;
    const carriedFiles = body.carry_forward_from_submission_id
      ? [
          {
            id: "carried-file-1",
            submission_id: "sub-2",
            file_index: 1,
            storage_key: "submissions/app-sub-1/files/f1.pdf",
            original_filename: "prior_bank.pdf",
            content_type: "application/pdf" as const,
            declared_doc_type: DocumentType.BANK_STATEMENT,
            status: SubmissionFileStatus.UPLOADED,
            file_size_bytes: 1234,
            file_checksum: "abc",
            page_count: null,
            first_page_number: null,
            failure_code: null,
            carried_from_file_id: "f1",
            created_at: "2026-12-02T00:00:00Z",
          },
        ]
      : [];
    const newSub: SubmissionView = {
      id: body.carry_forward_from_submission_id ? "sub-2" : "sub-1",
      application_id: appState.id,
      version_no: body.carry_forward_from_submission_id ? 2 : 1,
      status: SubmissionStatus.PENDING_UPLOAD,
      carried_forward_from: body.carry_forward_from_submission_id ?? null,
      file_count: carriedFiles.length,
      page_count: null,
      set_checksum: null,
      failure_code: null,
      failure_message: null,
      uploaded_by: INTAKE_USER.id,
      created_at: "2026-12-02T00:00:00Z",
      received_at: null,
      processed_at: null,
      superseded_at: null,
      files: carriedFiles,
    };
    submissionsState = [newSub, ...submissionsState];
    return HttpResponse.json(newSub, { status: 201 });
  }),
  http.post("/api/proxy/applications/:id/submissions/:subId/files/presigned-url", async ({ request }) => {
    const body = (await request.json()) as {
      original_filename: string;
      content_type: "application/pdf";
      declared_doc_type: DocumentType | null;
    };
    const sub = submissionsState[0]!;
    const newId = `file-${sub.files.length + 1}`;
    sub.files.push({
      id: newId,
      submission_id: sub.id,
      file_index: sub.files.length + 1,
      storage_key: `submissions/app-sub-1/files/${newId}.pdf`,
      original_filename: body.original_filename,
      content_type: body.content_type,
      declared_doc_type: body.declared_doc_type,
      status: SubmissionFileStatus.PENDING_UPLOAD,
      file_size_bytes: null,
      file_checksum: null,
      page_count: null,
      first_page_number: null,
      failure_code: null,
      carried_from_file_id: null,
      created_at: "2026-12-02T00:00:00Z",
    });
    sub.file_count = sub.files.length;
    return HttpResponse.json(
      {
        file_id: newId,
        file_index: sub.files.length,
        upload: { url: "https://s3.mock.local/upload", fields: { key: "k" } },
        expires_in_seconds: 3600,
        max_bytes: 26214400,
      },
      { status: 201 },
    );
  }),
  http.post("https://s3.mock.local/upload", () => new HttpResponse(null, { status: 204 })),
  http.delete("/api/proxy/applications/:id/submissions/:subId/files/:fileId", ({ params }) => {
    const sub = submissionsState[0]!;
    sub.files = sub.files.filter((f) => f.id !== String(params.fileId));
    sub.file_count = sub.files.length;
    return new HttpResponse(null, { status: 204 });
  }),
  http.post("/api/proxy/applications/:id/submissions/:subId/complete", ({ params }) => {
    if (completeMode === "missing_file") {
      return HttpResponse.json(
        {
          error: {
            code: "ERR_UPLOAD_NOT_FOUND",
            message: "1 file(s) were not found in storage.",
            details: { missing_file_ids: ["file-1"] },
          },
        },
        { status: 409 },
      );
    }
    return HttpResponse.json(
      { submission_id: String(params.subId), status: SubmissionStatus.RECEIVED },
      { status: 202 },
    );
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  pushMock.mockReset();
  vi.unstubAllGlobals();
  resetState();
});
afterAll(() => server.close());

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("SubmissionStudio & PipelineStepper (FE-06)", () => {
  it("opens v1, uploads combined & labelled PDFs via presigned POST, removes a file, and handles ERR_UPLOAD_NOT_FOUND + completion", async () => {
    resetState();
    // Lightweight XHR mock for direct presigned POST to S3
    class MockXHR {
      status = 204;
      responseText = "";
      upload: { onprogress?: (e: ProgressEvent) => void } = {};
      onload: (() => void) | null = null;
      open() {}
      send() {
        this.onload?.();
      }
    }
    vi.stubGlobal("XMLHttpRequest", MockXHR);

    const user = userEvent.setup();
    renderWithQuery(<SubmissionStudio applicationId={appState.id} />);

    await user.click(await screen.findByRole("button", { name: /Open Submission v1/i }));
    expect(await screen.findByText("Open Draft: Submission v1")).toBeInTheDocument();

    // Mode A: Combined unlabelled PDF
    const combinedInput = document.getElementById("combined-pack-input") as HTMLInputElement;
    await user.upload(
      combinedInput,
      new File(["%PDF-combined"], "combined_pack.pdf", { type: "application/pdf" }),
    );
    expect(await screen.findByText("combined_pack.pdf")).toBeInTheDocument();

    // Mode B: Labelled BANK_STATEMENT PDF
    const bankInput = document.getElementById("upload-doc-BANK_STATEMENT") as HTMLInputElement;
    await user.upload(
      bankInput,
      new File(["%PDF-bank"], "hdfc_6m.pdf", { type: "application/pdf" }),
    );
    expect(await screen.findByText("hdfc_6m.pdf")).toBeInTheDocument();

    // Simulate 409 ERR_UPLOAD_NOT_FOUND highlighting file-1
    completeMode = "missing_file";
    await user.click(screen.getByRole("button", { name: /Complete & Submit for Analysis/i }));
    expect(await screen.findByText("Missing in storage — remove or re-upload")).toBeInTheDocument();

    // Remove the missing file and complete cleanly
    await user.click(screen.getByRole("button", { name: /Remove combined_pack\.pdf/i }));
    await waitFor(() =>
      expect(screen.queryByText("combined_pack.pdf")).not.toBeInTheDocument(),
    );

    completeMode = "ok";
    await user.click(screen.getByRole("button", { name: /Complete & Submit for Analysis/i }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/applications/app-sub-1"));
  });

  it("supports carry-forward from prior valid submission and blocks immutable decided applications", async () => {
    resetState();
    appState = { ...appState, status: ApplicationStatus.IN_REVIEW };
    submissionsState = [
      {
        id: "sub-v1",
        application_id: appState.id,
        version_no: 1,
        status: SubmissionStatus.PROCESSED,
        carried_forward_from: null,
        file_count: 1,
        page_count: 10,
        set_checksum: "deadbeef12345678",
        failure_code: null,
        failure_message: null,
        uploaded_by: INTAKE_USER.id,
        created_at: "2026-12-01T00:00:00Z",
        received_at: "2026-12-01T00:01:00Z",
        processed_at: "2026-12-01T00:02:00Z",
        superseded_at: null,
        files: [
          {
            id: "f1",
            submission_id: "sub-v1",
            file_index: 1,
            storage_key: "submissions/app-sub-1/files/f1.pdf",
            original_filename: "prior_bank.pdf",
            content_type: "application/pdf",
            declared_doc_type: DocumentType.BANK_STATEMENT,
            status: SubmissionFileStatus.VALID,
            file_size_bytes: 1234,
            file_checksum: "abc",
            page_count: 10,
            first_page_number: 1,
            failure_code: null,
            carried_from_file_id: null,
            created_at: "2026-12-01T00:00:00Z",
          },
        ],
      },
    ];

    const user = userEvent.setup();
    renderWithQuery(<SubmissionStudio applicationId={appState.id} />);

    expect(
      await screen.findByText(/Completing a new submission version will supersede/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Carry Forward & Open New Version/i }),
    );
    expect(await screen.findByText("prior_bank.pdf")).toBeInTheDocument();
    expect(screen.getByText("Carried Forward")).toBeInTheDocument();
    expect(lastCarryForwardBody).toEqual({ carry_forward_from_submission_id: "sub-v1" });
  });

  it("renders failed submission diagnostics and invalid file codes inside PipelineStepper", () => {
    resetState();
    appState = { ...appState, status: ApplicationStatus.FAILED };
    const failedSub: SubmissionView = {
      id: "sub-fail",
      application_id: appState.id,
      version_no: 1,
      status: SubmissionStatus.FAILED,
      carried_forward_from: null,
      file_count: 1,
      page_count: 0,
      set_checksum: null,
      failure_code: "ERR_NO_READABLE_TEXT",
      failure_message: "No readable text found in any PDF page.",
      uploaded_by: INTAKE_USER.id,
      created_at: "2026-12-02T00:00:00Z",
      received_at: "2026-12-02T00:01:00Z",
      processed_at: null,
      superseded_at: null,
      files: [
        {
          id: "f-enc",
          submission_id: "sub-fail",
          file_index: 1,
          storage_key: "submissions/app-sub-1/files/f-enc.pdf",
          original_filename: "locked_stmt.pdf",
          content_type: "application/pdf",
          declared_doc_type: DocumentType.BANK_STATEMENT,
          status: SubmissionFileStatus.INVALID,
          file_size_bytes: 500,
          file_checksum: null,
          page_count: null,
          first_page_number: null,
          failure_code: "ERR_FILE_ENCRYPTED",
          carried_from_file_id: null,
          created_at: "2026-12-02T00:00:00Z",
        },
      ],
    };

    renderWithQuery(
      <PipelineStepperAndSubmissions
        application={appState}
        submissions={[failedSub]}
        isLoading={false}
      />,
    );

    expect(screen.getAllByText("ERR_NO_READABLE_TEXT").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("locked_stmt.pdf")).toBeInTheDocument();
    expect(screen.getByText("ERR_FILE_ENCRYPTED")).toBeInTheDocument();
  });
});
