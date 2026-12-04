# API_CONTRACT.md — Complete Endpoint Contract, Error Mapping & Backend Prerequisites

> Authoritative map between `D:\financial ai frontend` and `d:\Financial AI\docs\API_SPEC.md`. Base path `/api/v1` (proxied via Next.js `/api/proxy/*`). Auth header `X-API-Key` injected server-side by the BFF proxy (`FD-003`).

---

## 1. Endpoints by Module

### 1.1 Platform & Health (`F01`)
| Endpoint | Method | Auth | Frontend Usage |
|---|---|---|---|
| `/health` | `GET` | Public | Startup check (`{ status: "ok", version }`) |
| `/ready` | `GET` | Public | Topbar status pill (`database: "connected"\|"unreachable"`, `storage: "connected"\|"unreachable"`, `checkpointer: "AsyncPostgresSaver"\|"MemorySaver"\|"uninitialized"`, `version`) |
| `/api/v1/auth/me` | `GET` | Any active key | **PREREQUISITE (`FQ-1`):** resolves `{ id, display_name, email, role }` on login & session refresh |

### 1.2 Policy Profiles (`F03`, `F04`)
- `GET /api/v1/policies` (`ADMIN`, `UNDERWRITER`, `INTAKE`) → `{ items: [{ profile_key, version, name, ticket_size: {min, max}, tenure_months: {min, max}, required_documents: string[] }] }`.
- `GET /api/v1/policies/{profile_key}?version=` (`ADMIN`, `UNDERWRITER`, `INTAKE`) → `{ profile_key, version, is_active, content_hash, loaded_at, content }` (note `name` lives inside `content`). `404 ERR_NOT_FOUND` on unknown key/version.

### 1.3 Loan Applications (`F04`)
- `POST /api/v1/applications` (`ADMIN`, `INTAKE`) → `201 ApplicationView`. Errors: `422 ERR_VALIDATION`, `422 ERR_POLICY_PROFILE_NOT_FOUND`, `422 ERR_TICKET_OUT_OF_RANGE`, `409 ERR_DUPLICATE_EXTERNAL_REF`.
- `GET /api/v1/applications?status=&policy_profile_key=&min_tier=&limit=&cursor=` (All roles; `INTAKE` filtered to own `created_by`) → `{ items: ApplicationView[], next_cursor: string | null }`.
  - When `status=IN_REVIEW`, backend sorts `risk_tier DESC, created_at ASC` and emits 3-part URL-safe cursor `{tier}|{utcZ}|{id}`.
- `GET /api/v1/applications/{id}` (All roles; `404` for non-creator `INTAKE`) → `ApplicationView`.
- `PATCH /api/v1/applications/{id}` (`ADMIN`, `INTAKE`; `DRAFT` only) → `200 ApplicationView` or `409 ERR_INVALID_STATE`.
- `POST /api/v1/applications/{id}/retry` (`ADMIN`, `INTAKE`; `FAILED` only) → `202 { status: "ACCEPTED", application_id, submission_id }`.

### 1.4 Submissions & File Uploads (`F05`)
- `POST /api/v1/applications/{id}/submissions` (`ADMIN`, `INTAKE`) → optional `{ carry_forward_from_submission_id }` → `201 SubmissionView` (`PENDING_UPLOAD`). Errors: `409 ERR_APPLICATION_IMMUTABLE`, `409 ERR_INVALID_STATE` (open submission already exists).
- `GET /api/v1/applications/{id}/submissions` & `GET .../submissions/{sub_id}` (All roles) → `SubmissionView[]` / `SubmissionView`.
- `POST .../submissions/{sub_id}/files/presigned-url` (`ADMIN`, `INTAKE`) → `{ original_filename, content_type, declared_doc_type? }` → `201 { file_id, file_index, upload: { url, fields }, expires_in_seconds, max_bytes }`. Upload directly via HTTP **`POST` `FormData`** (S3 presigned POST, `upload.fields` first, `file` last). Currently accepts `application/pdf`; `image/jpeg` & `image/png` enable in backend `P1-15`. Errors: `422 ERR_UNSUPPORTED_FILE_TYPE`, `422 ERR_TOO_MANY_FILES`.
- `POST .../submissions/{sub_id}/files/upload` (`ADMIN`, `INTAKE`, dev `ENABLE_LOCAL_UPLOAD=true` only; else `404`) → multipart `file` + optional form field `declared_doc_type` → `201 SubmissionFileView`.
- `DELETE .../submissions/{sub_id}/files/{file_id}` (`ADMIN`, `INTAKE`, `PENDING_UPLOAD` only) → `204`.
- `POST .../submissions/{sub_id}/complete` (`ADMIN`, `INTAKE`) → `202 { submission_id, status: "RECEIVED" }`. Errors: `422 ERR_NO_FILES`, `409 ERR_UPLOAD_NOT_FOUND` (`details.missing_file_ids: string[]`), `409 ERR_APPLICATION_IMMUTABLE`.

### 1.5 Review Package, Findings, Ledger, Memo & Citations (`F06`, `F07`, `F08`, `F09`)
All read endpoints below allow `ADMIN` & `UNDERWRITER`, accept optional `?analysis_run_id=`, and are delivered by backend **`P1-12`** (develop with MSW fixtures in `FE-07`–`FE-10` if `P1-12` is not merged yet):
- `GET /api/v1/applications/{id}/review` → aggregated review package (`application`, `analysis_run`, `risk_tier`, `tier_reasons`, `comments_required`, `manifest`, `key_metrics`, `findings`, `memo_draft_markdown`).
- `GET /api/v1/applications/{id}/manifest` → documents + `missing_required_documents` + `unclassified_pages` + `duplicate_files`.
- `GET /api/v1/applications/{id}/metrics` → aggregates + monthly time series.
- `GET /api/v1/applications/{id}/findings?severity=&source=` → ordered `CRITICAL` → `LOW`.
- `GET /api/v1/applications/{id}/transactions?category=&direction=&from=&to=&limit=&cursor=` → paginated transactions + classification + `balance_check_ok` + `page_number`.
- `GET /api/v1/applications/{id}/memo` → latest Credit Memo Markdown + `version` + `content_hash`.
- `GET /api/v1/applications/{id}/pages/{page_number}` → `PageEvidenceView` (`page_text`, `text_method`, `source_filename`, `page_in_file`, `detected_type`, `confidence`).
- `POST /api/v1/applications/{id}/decision` (`UNDERWRITER` only, `created_by !== reviewer.id`) → `{ decision: "APPROVED" | "REJECTED", comments, analysis_run_id }` → `202 { status: "ACCEPTED", application_id, expected_status }`.

### 1.6 Audit & Admin (`F02`, `F10`)
- `GET /api/v1/applications/{id}/audit` (`ADMIN`, `UNDERWRITER`) → ordered application `audit_events`.
- `GET /api/v1/audit/verify?from_seq=&to_seq=` (`ADMIN`, `UNDERWRITER`) → `AuditChainVerifyResponse`.
- `GET /api/v1/applications/{id}/audit/verify` (`ADMIN`, `UNDERWRITER`) → chain verification through app's last event + app events.
- `POST /api/v1/admin/reviewers` (`ADMIN`) → `201 ReviewerView & { api_key }` (shown once).
- `GET /api/v1/admin/reviewers?limit=&cursor=` (`ADMIN`) → paginated `ReviewerView[]`.
- `POST /api/v1/admin/reviewers/{id}/rotate-key` (`ADMIN`) → `{ ...ReviewerView, api_key }` (shown once).
- `POST /api/v1/admin/reviewers/{id}/deactivate` (`ADMIN`) → `200 ReviewerView`.

---

## 2. Error Code → UI Recovery Mapping

| Error Code | HTTP | UI Presentation & Recovery Action |
|---|---|---|
| `ERR_UNAUTHENTICATED` / `ERR_INVALID_API_KEY` | 401 / 403 | Clear `ll_session` cookie, redirect to `/login` with clear message |
| `ERR_FORBIDDEN` | 403 | Inline role/Segregation-of-Duties banner (never crash layout) |
| `ERR_NOT_FOUND` | 404 | Empty/Not Found card with `"Back to Queue / Applications"` button |
| `ERR_VALIDATION` | 422 | Map `details.fields` / `details.field` directly to React Hook Form inputs |
| `ERR_TICKET_OUT_OF_RANGE` | 422 | Bind error to `requested_amount` or `requested_tenure_months` showing profile `[min, max]` |
| `ERR_POLICY_PROFILE_NOT_FOUND` | 422 | Bind to `policy_profile_key` selector + suggest reloading active profiles |
| `ERR_DUPLICATE_EXTERNAL_REF` | 409 | Bind directly to `external_ref` field with link/suggestion to search existing ref |
| `ERR_INVALID_STATE` | 409 | Refetch `application` query + banner explaining current state prevented action |
| `ERR_APPLICATION_IMMUTABLE` | 409 | Lock Draft/Upload controls + show decided badge |
| `ERR_STALE_ANALYSIS` | 409 | Blocking modal in Decision Dock: `"A newer submission superseded this run"` + **Reload Latest Review Package** button |
| `ERR_COMMENTS_REQUIRED` | 422 | Focus comment textarea + highlight tier threshold policy |
| `ERR_NO_FILES` / `ERR_UPLOAD_NOT_FOUND` | 422 / 409 | Highlight un-uploaded `file_id` rows in Submission Studio so user retries or deletes them |
| `ERR_UNSUPPORTED_FILE_TYPE` / `ERR_TOO_MANY_FILES` | 422 | Reject client-side before upload AND show backend message if server returns 422 |
| `ERR_RATE_LIMITED` | 429 | Non-blocking toast: `"Rate limit reached — please wait a few seconds"` |
| `ERR_STORAGE` / `ERR_INTERNAL` | 502 / 500 | Alert banner displaying `error.request_id` (copyable) for backend log lookup |

---

## 3. Backend Alignment Prerequisites (Confirmed before live integration)

1. **`GET /api/v1/auth/me` (`FQ-1`):** Required so `INTAKE` and `UNDERWRITER` keys can sign in and retrieve their `id`, `display_name`, and `role` without hitting `/admin/reviewers`.
2. **Backend Readiness (`P1-12` & `P1-15`):** Backend tasks `P1-01`–`P1-11` are implemented on disk (Policies, Applications, Submissions, Audit, Admin). Review/Decision endpoints (`P1-12`) and JPEG/PNG image uploads (`P1-15`) are upcoming in Phase 1 — `FE-07`–`FE-10` build cleanly against MSW mocks first if `P1-12` is not yet merged, and image upload controls in `FE-06` respect `NEXT_PUBLIC_IMAGES_ENABLED`.
3. **S3 / MinIO Bucket CORS & Origin (`FQ-2`):** FastAPI `CORSMiddleware` already allows `GET, POST, PATCH, DELETE`, and browser direct presigned `POST` uploads require S3/MinIO bucket `AllowedOrigins` to permit `http://localhost:3000` (and FastAPI `ALLOWED_ORIGINS` if calling without the Next.js BFF).
4. **Optional Presigned File View (`FQ-3`):** `GET /pages/{page_number}` covers Phase 1 text citations completely; adding an optional presigned download/view URL endpoint later enables side-by-side raw PDF/image visual inspection next to `LLM_VISION` text.
