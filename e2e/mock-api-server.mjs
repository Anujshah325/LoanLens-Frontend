import http from "node:http";

const PORT = Number(process.env.MOCK_API_PORT ?? 8011);

const INITIAL_REVIEWERS = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    api_key: "ll_e2e_intake_key",
    display_name: "Isha Intake",
    email: "isha@loanlens.e2e",
    role: "INTAKE",
    is_active: true,
    created_at: "2026-12-01T08:00:00Z",
    last_used_at: "2026-12-04T08:00:00Z",
    deactivated_at: null,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    api_key: "ll_e2e_underwriter_key",
    display_name: "Uday Underwriter",
    email: "uday@loanlens.e2e",
    role: "UNDERWRITER",
    is_active: true,
    created_at: "2026-12-01T08:00:00Z",
    last_used_at: "2026-12-04T08:15:00Z",
    deactivated_at: null,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    api_key: "ll_e2e_admin_key",
    display_name: "Arjun Admin",
    email: "arjun@loanlens.e2e",
    role: "ADMIN",
    is_active: true,
    created_at: "2026-12-01T08:00:00Z",
    last_used_at: "2026-12-04T08:30:00Z",
    deactivated_at: null,
  },
];

const POLICIES = [
  {
    profile_key: "working_capital_small",
    version: "1.0.0",
    name: "Working Capital Small",
    description: "MSME working capital underwriting policy",
    currency: "INR",
    ticket_size: { min: "200000.00", max: "5000000.00" },
    tenure_months: { min: 6, max: 36 },
    default_interest_rate_annual: "0.16",
    required_documents: [{ type: "BANK_STATEMENT", severity_if_missing: "HIGH" }],
    extraction: {},
    metrics: {},
    tolerances: {
      gst_bank_ratio_min: "0.70",
      gst_bank_ratio_max: "1.30",
      itr_gst_pct: "0.15",
      financials_gst_pct: "0.15",
    },
    limits: {
      foir_max: "0.50",
      dscr_min: "1.25",
      dpd_high: 30,
      dpd_critical: 90,
      enquiries_6m_max: 6,
    },
    severity_overrides: {},
    ai_findings: {},
    tier_rules: [
      {
        id: "RULE_FOIR_BREACH",
        description: "FOIR above 50% escalates minimum Tier 3.",
        when: { foir_ratio: "> 0.50" },
        tier_floor: 3,
      },
    ],
    review: {
      comments_required_from_tier: 3,
      sla_hours_by_tier: { "1": 4, "2": 8, "3": 24, "4": 48 },
    },
  },
  {
    profile_key: "term_loan_mid",
    version: "1.0.0",
    name: "Term Loan Mid",
    description: "Growth-stage term loan with DSCR, GST, ITR, and Bureau requirements",
    currency: "INR",
    ticket_size: { min: "5000000.00", max: "20000000.00" },
    tenure_months: { min: 12, max: 60 },
    default_interest_rate_annual: "0.14",
    required_documents: [
      { type: "BANK_STATEMENT", severity_if_missing: "HIGH" },
      { type: "GST_RETURN", severity_if_missing: "HIGH" },
      { type: "ITR", severity_if_missing: "HIGH" },
      { type: "BUREAU_REPORT", severity_if_missing: "HIGH" },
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
    tier_rules: [
      {
        id: "RULE_DSCR_MIN",
        description: "DSCR below 1.25x requires senior review.",
        when: { dscr: "< 1.25" },
        tier_floor: 3,
      },
    ],
    review: {
      comments_required_from_tier: 3,
      sla_hours_by_tier: { "1": 4, "2": 8, "3": 24, "4": 48 },
    },
  },
];

function stripKey(r) {
  return {
    id: r.id,
    display_name: r.display_name,
    email: r.email,
    role: r.role,
    is_active: r.is_active,
    created_at: r.created_at,
    last_used_at: r.last_used_at,
    deactivated_at: r.deactivated_at,
  };
}

function buildInitialState() {
  const preloadedApp = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    external_ref: "LOS-E2E-101",
    policy_profile_key: "working_capital_small",
    status: "IN_REVIEW",
    business_name: "Deccan Auto Components",
    applicant_name: "Raghavendra Kulkarni",
    declared_pan: "AABCD1234E",
    declared_gstin: "27AABCD1234E1Z5",
    requested_amount: "1500000.00",
    requested_tenure_months: 24,
    requested_interest_rate_annual: "0.16",
    declared_monthly_revenue: "800000.00",
    declared_annual_turnover: "9600000.00",
    declared_existing_emi_total: "25000.00",
    loan_purpose: "Machining capacity expansion",
    created_by: "11111111-1111-4111-8111-111111111111",
    created_at: "2026-12-03T10:00:00Z",
    updated_at: "2026-12-04T08:00:00Z",
    submitted_at: "2026-12-04T07:30:00Z",
    decided_at: null,
    latest_submission: {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
      version_no: 1,
      status: "PROCESSED",
      page_count: 18,
    },
    current_analysis_run: {
      id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
      status: "AWAITING_DECISION",
      risk_tier: 3,
    },
    decision: null,
  };

  const failedApp = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
    external_ref: "LOS-E2E-FAIL",
    policy_profile_key: "working_capital_small",
    status: "FAILED",
    business_name: "Vindhya Hardware",
    applicant_name: "Savitri Verma",
    declared_pan: null,
    declared_gstin: null,
    requested_amount: "600000.00",
    requested_tenure_months: 12,
    requested_interest_rate_annual: "0.16",
    declared_monthly_revenue: "350000.00",
    declared_annual_turnover: null,
    declared_existing_emi_total: "10000.00",
    loan_purpose: "Inventory replenishment",
    created_by: "11111111-1111-4111-8111-111111111111",
    created_at: "2026-12-02T09:00:00Z",
    updated_at: "2026-12-02T09:30:00Z",
    submitted_at: "2026-12-02T09:10:00Z",
    decided_at: null,
    latest_submission: {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
      version_no: 1,
      status: "FAILED",
      page_count: 0,
    },
    current_analysis_run: null,
    decision: null,
  };

  return {
    applications: [preloadedApp, failedApp],
    submissionsByApp: new Map([
      [
        preloadedApp.id,
        [
          {
            id: preloadedApp.latest_submission.id,
            application_id: preloadedApp.id,
            version_no: 1,
            status: "PROCESSED",
            carried_forward_from: null,
            file_count: 2,
            page_count: 18,
            set_checksum: "e2e9911aabbccddeeff00112233445566",
            failure_code: null,
            failure_message: null,
            uploaded_by: "11111111-1111-4111-8111-111111111111",
            created_at: "2026-12-04T07:25:00Z",
            received_at: "2026-12-04T07:26:00Z",
            processed_at: "2026-12-04T07:30:00Z",
            superseded_at: null,
            files: [
              {
                id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd1",
                submission_id: preloadedApp.latest_submission.id,
                file_index: 0,
                storage_key: "submissions/bank_apr_sep.pdf",
                original_filename: "deccan_bank_6m.pdf",
                content_type: "application/pdf",
                declared_doc_type: "BANK_STATEMENT",
                status: "VALID",
                file_size_bytes: 120400,
                file_checksum: "aaaabbbbccccdddd",
                page_count: 12,
                first_page_number: 1,
                failure_code: null,
                carried_from_file_id: null,
                created_at: "2026-12-04T07:25:00Z",
              },
            ],
          },
        ],
      ],
      [
        failedApp.id,
        [
          {
            id: failedApp.latest_submission.id,
            application_id: failedApp.id,
            version_no: 1,
            status: "FAILED",
            carried_forward_from: null,
            file_count: 1,
            page_count: 0,
            set_checksum: null,
            failure_code: "ERR_NO_READABLE_TEXT",
            failure_message: "Unable to extract legible text from scanned statement.",
            uploaded_by: "11111111-1111-4111-8111-111111111111",
            created_at: "2026-12-02T09:10:00Z",
            received_at: "2026-12-02T09:11:00Z",
            processed_at: null,
            superseded_at: null,
            files: [],
          },
        ],
      ],
    ]),
    reviewers: INITIAL_REVIEWERS.map((r) => ({ ...r })),
    decisionPollCount: 0,
    memoVersion: 1,
  };
}

let state = buildInitialState();

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function authenticate(req, res) {
  const key = req.headers["x-api-key"];
  const found =
    typeof key === "string"
      ? state.reviewers.find((r) => r.api_key === key && r.is_active)
      : undefined;
  if (!found) {
    sendJson(res, 401, {
      error: {
        code: "ERR_INVALID_API_KEY",
        message: "Invalid or inactive API key.",
        request_id: "e2e",
        details: {},
      },
    });
    return null;
  }
  return stripKey(found);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  const method = req.method ?? "GET";

  if (method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "*",
    });
    res.end();
    return;
  }

  if (path === "/__e2e/reset" && method === "POST") {
    state = buildInitialState();
    sendJson(res, 200, { ok: true });
    return;
  }

  if (path === "/ready" && method === "GET") {
    sendJson(res, 200, {
      status: "ready",
      database: "connected",
      storage: "connected",
      checkpointer: "AsyncPostgresSaver",
      version: "0.1.0-e2e",
    });
    return;
  }

  if (path === "/_mock_s3/upload" && method === "POST") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    });
    res.end();
    return;
  }

  const actor = authenticate(req, res);
  if (!actor) {
    return;
  }

  if (path === "/api/v1/auth/me" && method === "GET") {
    sendJson(res, 200, actor);
    return;
  }

  if (path === "/api/v1/policies" && method === "GET") {
    sendJson(res, 200, {
      items: POLICIES.map((p) => ({
        profile_key: p.profile_key,
        version: p.version,
        name: p.name,
        ticket_size: p.ticket_size,
        tenure_months: p.tenure_months,
        required_documents: p.required_documents.map((d) => d.type),
      })),
    });
    return;
  }

  if (path.startsWith("/api/v1/policies/") && method === "GET") {
    const key = decodeURIComponent(path.slice("/api/v1/policies/".length));
    const p = POLICIES.find((item) => item.profile_key === key);
    if (!p) {
      sendJson(res, 404, {
        error: {
          code: "ERR_NOT_FOUND",
          message: `Policy profile "${key}" not found.`,
          request_id: "e2e",
          details: {},
        },
      });
      return;
    }
    sendJson(res, 200, {
      profile_key: p.profile_key,
      version: p.version,
      is_active: true,
      content_hash: "e2epolicyhash123456",
      loaded_at: "2026-12-01T00:00:00Z",
      content: p,
    });
    return;
  }

  if (path === "/api/v1/applications" && method === "GET") {
    const statusFilter = url.searchParams.get("status");
    const items = statusFilter
      ? state.applications.filter((a) => a.status === statusFilter)
      : state.applications;
    sendJson(res, 200, { items, next_cursor: null });
    return;
  }

  if (path === "/api/v1/applications" && method === "POST") {
    const body = await readJsonBody(req);
    const id = `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa0${state.applications.length + 2}`;
    const created = {
      id,
      external_ref: body.external_ref ?? null,
      policy_profile_key: body.policy_profile_key ?? "working_capital_small",
      status: "DRAFT",
      business_name: body.business_name ?? "Untitled Business",
      applicant_name: body.applicant_name ?? "Untitled Applicant",
      declared_pan: body.declared_pan ?? null,
      declared_gstin: body.declared_gstin ?? null,
      requested_amount: body.requested_amount ?? "500000.00",
      requested_tenure_months: body.requested_tenure_months ?? 12,
      requested_interest_rate_annual: body.requested_interest_rate_annual ?? "0.16",
      declared_monthly_revenue: body.declared_monthly_revenue ?? "400000.00",
      declared_annual_turnover: body.declared_annual_turnover ?? null,
      declared_existing_emi_total: body.declared_existing_emi_total ?? "0.00",
      loan_purpose: body.loan_purpose ?? null,
      created_by: actor.id,
      created_at: "2026-12-04T09:00:00Z",
      updated_at: "2026-12-04T09:00:00Z",
      submitted_at: null,
      decided_at: null,
      latest_submission: null,
      current_analysis_run: null,
      decision: null,
    };
    state.applications.unshift(created);
    state.submissionsByApp.set(id, []);
    sendJson(res, 201, created);
    return;
  }

  const appMatch = /^\/api\/v1\/applications\/([^/]+)(.*)$/.exec(path);
  if (appMatch) {
    const appId = decodeURIComponent(appMatch[1] ?? "");
    const suffix = appMatch[2] ?? "";
    const app = state.applications.find((a) => a.id === appId);
    if (!app) {
      sendJson(res, 404, {
        error: { code: "ERR_NOT_FOUND", message: "Application not found", request_id: "e2e", details: {} },
      });
      return;
    }

    if (suffix === "" && method === "GET") {
      if (state.decisionPollCount > 0 && app.status === "IN_REVIEW") {
        app.status = "REFERRED_FOR_SANCTION";
        app.decided_at = "2026-12-04T09:10:00Z";
        app.decision = {
          decision: "APPROVED",
          reviewer_id: actor.id,
          decided_at: "2026-12-04T09:10:00Z",
          comments: "Sanction approved subject to monthly GST reconciliation.",
        };
      }
      sendJson(res, 200, app);
      return;
    }

    if (suffix === "" && method === "PATCH") {
      const patch = await readJsonBody(req);
      Object.assign(app, patch, { updated_at: "2026-12-04T09:00:30Z" });
      sendJson(res, 200, app);
      return;
    }

    if (suffix === "/retry" && method === "POST") {
      app.status = "PROCESSING";
      app.updated_at = "2026-12-04T09:05:00Z";
      sendJson(res, 202, { application_id: appId, status: "PROCESSING" });
      return;
    }

    if (suffix === "/submissions" && method === "GET") {
      sendJson(res, 200, state.submissionsByApp.get(appId) ?? []);
      return;
    }

    if (suffix === "/submissions" && method === "POST") {
      const list = state.submissionsByApp.get(appId) ?? [];
      const sub = {
        id: `sub-e2e-${list.length + 1}`,
        application_id: appId,
        version_no: list.length + 1,
        status: "PENDING_UPLOAD",
        carried_forward_from: null,
        file_count: 0,
        page_count: null,
        set_checksum: null,
        failure_code: null,
        failure_message: null,
        uploaded_by: actor.id,
        created_at: "2026-12-04T09:01:00Z",
        received_at: null,
        processed_at: null,
        superseded_at: null,
        files: [],
      };
      list.unshift(sub);
      state.submissionsByApp.set(appId, list);
      sendJson(res, 201, sub);
      return;
    }

    const presignMatch = /^\/submissions\/([^/]+)\/files\/presigned-url$/.exec(suffix);
    if (presignMatch && method === "POST") {
      const subId = presignMatch[1];
      const body = await readJsonBody(req);
      const list = state.submissionsByApp.get(appId) ?? [];
      const sub = list.find((s) => s.id === subId);
      const fileId = `file-e2e-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      if (sub) {
        sub.files.push({
          id: fileId,
          submission_id: subId,
          file_index: sub.files.length,
          storage_key: `submissions/${subId}/${body.original_filename ?? "doc.pdf"}`,
          original_filename: body.original_filename ?? "doc.pdf",
          content_type: body.content_type ?? "application/pdf",
          declared_doc_type: body.declared_doc_type ?? null,
          status: "VALID",
          file_size_bytes: 1024,
          file_checksum: "mockchecksum123",
          page_count: null,
          first_page_number: null,
          failure_code: null,
          carried_from_file_id: null,
          created_at: "2026-12-04T09:02:00Z",
        });
        sub.file_count = sub.files.length;
      }
      sendJson(res, 200, {
        file_id: fileId,
        storage_key: `submissions/${subId}/${body.original_filename ?? "doc.pdf"}`,
        expires_at: "2026-12-04T10:00:00Z",
        upload: {
          url: `http://127.0.0.1:${PORT}/_mock_s3/upload`,
          fields: { key: `submissions/${subId}/mock` },
        },
      });
      return;
    }

    const deleteFileMatch = /^\/submissions\/([^/]+)\/files\/([^/]+)$/.exec(suffix);
    if (deleteFileMatch && method === "DELETE") {
      const subId = deleteFileMatch[1];
      const fileId = deleteFileMatch[2];
      const list = state.submissionsByApp.get(appId) ?? [];
      const sub = list.find((s) => s.id === subId);
      if (sub) {
        sub.files = sub.files.filter((f) => f.id !== fileId);
        sub.file_count = sub.files.length;
      }
      res.writeHead(204, { "Access-Control-Allow-Origin": "*" });
      res.end();
      return;
    }

    const completeMatch = /^\/submissions\/([^/]+)\/complete$/.exec(suffix);
    if (completeMatch && method === "POST") {
      const subId = completeMatch[1];
      const list = state.submissionsByApp.get(appId) ?? [];
      const sub = list.find((s) => s.id === subId);
      if (sub) {
        sub.status = "RECEIVED";
      }
      app.status = "SUBMITTED";
      app.submitted_at = "2026-12-04T09:03:00Z";
      sendJson(res, 202, {
        submission_id: subId,
        application_id: appId,
        status: "RECEIVED",
        analysis_run_id: `run-pending-${appId}`,
      });
      return;
    }

    if (suffix === "/review" && method === "GET") {
      const requestedRunId = url.searchParams.get("analysis_run_id");
      const currentRunId = app.current_analysis_run?.id ?? "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";
      const isHistoric = requestedRunId && requestedRunId !== currentRunId;

      const availableRuns = [
        {
          id: currentRunId,
          status: "AWAITING_DECISION",
          policy_profile_key: "working_capital_small",
          policy_version: "1.0.0",
          prompt_versions: { ai_review: "2.0" },
          llm_provider: "anthropic",
          llm_model: "claude-sonnet-4-5",
          completed_at: "2026-12-04T07:30:00Z",
        },
        {
          id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc0",
          status: "SUPERSEDED",
          policy_profile_key: "working_capital_small",
          policy_version: "1.0.0",
          prompt_versions: { ai_review: "1.0" },
          llm_provider: "anthropic",
          llm_model: "claude-sonnet-4-5",
          completed_at: "2026-12-03T18:00:00Z",
        },
      ];

      const selectedRun =
        availableRuns.find((r) => r.id === requestedRunId) ?? availableRuns[0];

      sendJson(res, 200, {
        application: app,
        analysis_run: selectedRun,
        available_runs: availableRuns,
        risk_tier: isHistoric ? 2 : 3,
        tier_reasons: [{ source: "RULE", ref: "RULE_FOIR_BREACH", tier: 3 }],
        comments_required: true,
        manifest: {
          entries: [
            {
              document_id: "doc-1",
              doc_type: "BANK_STATEMENT",
              page_start: 1,
              page_end: 12,
              confidence: "0.97",
              source_filename: "deccan_bank_6m.pdf",
              type_verified: true,
              text_method: "PDF_TEXT",
              extraction_status: "EXTRACTED",
            },
            {
              document_id: "doc-2",
              doc_type: "GST_RETURN",
              page_start: 13,
              page_end: 18,
              confidence: "0.94",
              source_filename: "deccan_gstr3b.pdf",
              type_verified: true,
              text_method: "LLM_VISION",
              extraction_status: "EXTRACTED",
            },
          ],
          missing_required_documents: [],
          unknown_page_numbers: [],
          image_only_page_numbers: [],
        },
        key_metrics: {
          verified_monthly_revenue: "620000.00",
          detected_emi_total: "55000.00",
          proposed_emi: "73000.00",
          foir_ratio: "0.52",
          bounce_count: "1",
          negative_balance_days: "0",
          cash_deposit_ratio: "0.03",
          gst_turnover_window_total: "1600000.00",
          gst_to_bank_ratio: "0.6400",
          gst_filing_gap_count: "1",
          gst_late_filing_count: "0",
          itr_latest_turnover: "8400000.00",
          itr_to_gst_annual_ratio: "0.8800",
          dscr: "1.12",
          bureau_max_dpd_12m: "45",
          bureau_active_accounts: "3",
          bureau_enquiries_6m: "4",
          bureau_emi_total: "55000.00",
        },
        findings: [
          {
            id: "fnd-e2e-xdoc",
            analysis_run_id: selectedRun.id,
            code: "FND_XDOC_GST_VS_BANK",
            category: "CROSS_DOCUMENT",
            severity: "HIGH",
            source: "RULE",
            title: "GST turnover trails verified bank inflows",
            description: "Aligned GSTR-3B sales represent 64.0% of verified bank credits.",
            citations: [{ page_number: 13, field: "gst_turnover" }],
            values: { gst_to_bank_ratio: "0.6400" },
            policy_rule_id: "RULE_XDOC",
            confidence: null,
            created_at: "2026-12-04T07:30:00Z",
          },
          {
            id: "fnd-e2e-ai",
            analysis_run_id: selectedRun.id,
            code: "FND_AI_NOTE_CONCENTRATION",
            category: "BANKING_BEHAVIOUR",
            severity: "MEDIUM",
            source: "AI",
            title: "Audited notes reference top-2 OEM buyer concentration",
            description: "Working capital receivables rely on two Tier-1 automotive buyers.",
            citations: [
              {
                document_id: "doc-2",
                page_number: 14,
                quote: "Top two OEM customers account for 74% of billed receivables.",
              },
            ],
            values: {},
            policy_rule_id: null,
            confidence: "0.92",
            created_at: "2026-12-04T07:30:00Z",
          },
          {
            id: "fnd-e2e-doc",
            analysis_run_id: selectedRun.id,
            code: "FND_DOC_GST_ANNEXURE_MISSING",
            category: "COMPLETENESS",
            severity: "LOW",
            source: "RULE",
            title: "Supporting GST annexure missing",
            description: "Manifest check noted missing quarterly reconciliation annexure.",
            citations: [{ field: "manifest" }],
            values: {},
            policy_rule_id: null,
            confidence: null,
            created_at: "2026-12-04T07:30:00Z",
          },
        ],
        memo_draft_markdown: "## Credit Memo Draft\n\n- Verified Monthly Revenue: ₹6,20,000.00",
      });
      return;
    }

    if (suffix === "/metrics" && method === "GET") {
      sendJson(res, 200, {
        metrics: [
          { metric_key: "monthly_operating_credits", period: "2026-07", value: "1200000.00", unit: "INR", details: {} },
          { metric_key: "monthly_gst_turnover", period: "2026-07", value: "750000.00", unit: "INR", details: {} },
          { metric_key: "monthly_operating_credits", period: "2026-08", value: "1300000.00", unit: "INR", details: {} },
          { metric_key: "monthly_gst_turnover", period: "2026-08", value: "850000.00", unit: "INR", details: {} },
        ],
      });
      return;
    }

    if (suffix === "/manifest" && method === "GET") {
      sendJson(res, 200, {
        entries: [
          {
            document_id: "doc-1",
            doc_type: "BANK_STATEMENT",
            page_start: 1,
            page_end: 12,
            confidence: "0.97",
            source_filename: "deccan_bank_6m.pdf",
            type_verified: true,
            text_method: "PDF_TEXT",
            extraction_status: "EXTRACTED",
          },
          {
            document_id: "doc-2",
            doc_type: "GST_RETURN",
            page_start: 13,
            page_end: 18,
            confidence: "0.94",
            source_filename: "deccan_gstr3b.pdf",
            type_verified: true,
            text_method: "LLM_VISION",
            extraction_status: "EXTRACTED",
          },
        ],
        missing_required_documents: [],
        unknown_page_numbers: [],
        image_only_page_numbers: [],
      });
      return;
    }

    if (suffix === "/findings" && method === "GET") {
      sendJson(res, 200, { items: [] });
      return;
    }

    if (suffix === "/transactions" && method === "GET") {
      sendJson(res, 200, {
        items: [
          {
            id: "txn-e2e-1",
            page_number: 7,
            txn_date: "2026-07-12",
            narration: "NEFT INWARD BHARAT GEARS LTD",
            direction: "CREDIT",
            amount: "450000.00",
            balance_after: "1250000.00",
            balance_check_ok: true,
            category: "OPERATING_REVENUE",
            rule_tags: ["NEFT"],
          },
        ],
        next_cursor: null,
      });
      return;
    }

    const pageMatch = /^\/pages\/(\d+)$/.exec(suffix);
    if (pageMatch && method === "GET") {
      const pageNo = Number(pageMatch[1]);
      sendJson(res, 200, {
        submission_id: app.latest_submission?.id ?? "sub-1",
        page_number: pageNo,
        file_id: "doc-2",
        source_filename: "deccan_gstr3b.pdf",
        page_in_file: 2,
        page_text:
          "Receivables Note 4:\nTop two OEM customers account for 74% of billed receivables.",
        text_method: "LLM_VISION",
        vision_confidence: "0.93",
        detected_type: "GST_RETURN",
        confidence: "0.94",
        method: "LLM",
      });
      return;
    }

    if (suffix === "/decision" && method === "POST") {
      const body = await readJsonBody(req);
      if (actor.role !== "UNDERWRITER" || actor.id === app.created_by) {
        sendJson(res, 403, {
          error: { code: "ERR_FORBIDDEN", message: "Forbidden decision actor", request_id: "e2e", details: {} },
        });
        return;
      }
      state.decisionPollCount += 1;
      state.memoVersion = 2;
      app.status = "REFERRED_FOR_SANCTION";
      app.decided_at = "2026-12-04T09:10:00Z";
      app.decision = {
        decision: body.decision ?? "APPROVED",
        reviewer_id: actor.id,
        decided_at: "2026-12-04T09:10:00Z",
        comments: body.comments ?? "",
      };
      sendJson(res, 202, {
        application_id: appId,
        decision: app.decision.decision,
        status: app.status,
      });
      return;
    }

    if (suffix === "/memo" && method === "GET") {
      const isFinal = app.status === "REFERRED_FOR_SANCTION" || app.status === "REJECTED";
      sendJson(res, 200, {
        id: "memo-e2e-1",
        application_id: appId,
        analysis_run_id: app.current_analysis_run?.id ?? "run-1",
        status: isFinal ? "FINAL" : "DRAFT",
        version_no: state.memoVersion,
        content_markdown: isFinal
          ? "# Final Credit Memo\n\nDecision recorded by Uday Underwriter."
          : "## Credit Memo Draft",
        content_hash: "a".repeat(64),
        generated_at: "2026-12-04T09:10:00Z",
      });
      return;
    }

    const auditEvents = [
      {
        seq: 1,
        event_id: "evt-e2e-1",
        event_type: "APPLICATION_CREATED",
        application_id: appId,
        analysis_run_id: null,
        actor_type: "REVIEWER",
        actor_id: app.created_by,
        payload: { external_ref: app.external_ref },
        payload_hash: "1".repeat(64),
        prev_hash: "0".repeat(64),
        self_hash: "2".repeat(64),
        occurred_at: "2026-12-03T10:00:00Z",
      },
    ];

    if (suffix === "/audit" && method === "GET") {
      sendJson(res, 200, { application_id: appId, events: auditEvents });
      return;
    }

    if (suffix === "/audit/verify" && method === "GET") {
      sendJson(res, 200, {
        application_id: appId,
        chain_intact: true,
        events_checked: 1,
        first_broken_seq: null,
        problems: [],
        events: auditEvents,
      });
      return;
    }
  }

  if (path === "/api/v1/audit/verify" && method === "GET") {
    sendJson(res, 200, {
      chain_intact: true,
      events_checked: 24,
      first_broken_seq: null,
      problems: [],
    });
    return;
  }

  if (path === "/api/v1/admin/reviewers" && method === "GET") {
    if (actor.role !== "ADMIN") {
      sendJson(res, 403, { error: { code: "ERR_FORBIDDEN", message: "ADMIN role required", request_id: "e2e", details: {} } });
      return;
    }
    sendJson(res, 200, { items: state.reviewers.map(stripKey), next_cursor: null });
    return;
  }

  if (path === "/api/v1/admin/reviewers" && method === "POST") {
    if (actor.role !== "ADMIN") {
      sendJson(res, 403, { error: { code: "ERR_FORBIDDEN", message: "ADMIN role required", request_id: "e2e", details: {} } });
      return;
    }
    const body = await readJsonBody(req);
    const createdKey = "ll_e2e_one_time_provisioned_secret";
    const created = {
      id: `99999999-9999-4999-8999-99999999990${state.reviewers.length + 1}`,
      api_key: createdKey,
      display_name: body.display_name,
      email: body.email ?? null,
      role: body.role ?? "UNDERWRITER",
      is_active: true,
      created_at: "2026-12-04T09:20:00Z",
      last_used_at: null,
      deactivated_at: null,
    };
    state.reviewers.unshift(created);
    sendJson(res, 201, { ...stripKey(created), api_key: createdKey });
    return;
  }

  const rotateMatch = /^\/api\/v1\/admin\/reviewers\/([^/]+)\/rotate-key$/.exec(path);
  if (rotateMatch && method === "POST") {
    if (actor.role !== "ADMIN") {
      sendJson(res, 403, { error: { code: "ERR_FORBIDDEN", message: "ADMIN role required", request_id: "e2e", details: {} } });
      return;
    }
    const id = decodeURIComponent(rotateMatch[1] ?? "");
    const target = state.reviewers.find((r) => r.id === id);
    if (!target) {
      sendJson(res, 404, { error: { code: "ERR_NOT_FOUND", message: "Reviewer not found", request_id: "e2e", details: {} } });
      return;
    }
    const nextKey = "ll_e2e_rotated_one_time_secret_789";
    target.api_key = nextKey;
    sendJson(res, 200, { ...stripKey(target), api_key: nextKey });
    return;
  }

  const deactivateMatch = /^\/api\/v1\/admin\/reviewers\/([^/]+)\/deactivate$/.exec(path);
  if (deactivateMatch && method === "POST") {
    if (actor.role !== "ADMIN") {
      sendJson(res, 403, { error: { code: "ERR_FORBIDDEN", message: "ADMIN role required", request_id: "e2e", details: {} } });
      return;
    }
    const id = decodeURIComponent(deactivateMatch[1] ?? "");
    const target = state.reviewers.find((r) => r.id === id);
    if (!target) {
      sendJson(res, 404, { error: { code: "ERR_NOT_FOUND", message: "Reviewer not found", request_id: "e2e", details: {} } });
      return;
    }
    const activeAdmins = state.reviewers.filter((r) => r.is_active && r.role === "ADMIN");
    if (target.is_active && target.role === "ADMIN" && activeAdmins.length <= 1) {
      sendJson(res, 409, {
        error: {
          code: "ERR_INVALID_STATE",
          message: "Cannot deactivate the last remaining active ADMIN reviewer.",
          request_id: "e2e",
          details: {},
        },
      });
      return;
    }
    target.is_active = false;
    target.deactivated_at = "2026-12-04T09:25:00Z";
    sendJson(res, 200, stripKey(target));
    return;
  }

  sendJson(res, 404, {
    error: { code: "ERR_NOT_FOUND", message: `Unhandled mock route: ${method} ${path}`, request_id: "e2e", details: {} },
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-api] listening on http://127.0.0.1:${PORT}`);
});
