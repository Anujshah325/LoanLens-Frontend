# END_TO_END_FLOW.md — User & Data Journey Across Screens

> Plain-language walkthrough of every LoanLens screen in order, showing which FastAPI endpoints fire and what the user sees at every state transition.

---

## 1. End-to-End 9-Stage UI Walkthrough

### Stage 1 — Sign In & Session Resolution (`/login`)
1. Operator enters their LoanLens API key (`ll_...`).
2. Frontend `POST /api/auth/login` calls the Next.js BFF, validates the key against FastAPI (`GET /api/v1/auth/me` — *see Backend Gap `FQ-1`*), and stores the key inside an encrypted `HttpOnly` cookie `ll_session`.
3. App redirects by role:
   - `UNDERWRITER` → `/queue` (Needs Review priority list)
   - `INTAKE` / `ADMIN` → `/applications`

### Stage 2 — Application Creation (`/applications/new`) [Role: `INTAKE`, `ADMIN`]
1. Intake picks a **Policy Profile** from dropdown populated by `GET /api/v1/policies` (e.g., `working_capital_small`, `term_loan_mid`).
2. Right-hand **Profile Guardrail Card** dynamically shows:
   - Allowed Loan Ticket (`₹2,00,000.00 – ₹25,00,000.00`) & Tenure (`6 – 36 months`)
   - Required Documents list (`BANK_STATEMENT`, etc.)
3. Intake enters `external_ref` (`LOS-2026-000123`), business/applicant names, optional PAN & GSTIN (live 3–12 char PAN↔GSTIN cross-check hint), requested amount/tenure/rate, monthly revenue, annual turnover, and existing EMIs.
4. `POST /api/v1/applications` creates the `DRAFT` application → navigates to `/applications/[id]/submit`. (Any inline edits while still `DRAFT` use `PATCH /api/v1/applications/{id}`.)

### Stage 3 — Dual-Mode Document Upload (`/applications/[id]/submit`) [Role: `INTAKE`, `ADMIN`]
1. UI calls `POST /api/v1/applications/{id}/submissions` (optionally passing `{ carry_forward_from_submission_id }` if updating an existing case).
2. Submission Studio opens version `vN` in `PENDING_UPLOAD`:
   - **Carry-Forward Banner (if prior version exists):** Shows prior valid files ready to unlink (`DELETE .../files/{file_id}`) or keep untouched.
   - **Zone A (Combined PDF):** Drop one multi-document unlabelled PDF (`declared_doc_type = null`).
   - **Zone B (Labelled One-by-One):** Checklist rows for each `DocumentType` (`BANK_STATEMENT`, `GST_RETURN`, `ITR`, `KYC`, etc.) accepting PDF, JPEG, or PNG.
3. For each file added:
   - `POST .../files/presigned-url` → direct upload to S3/MinIO URL with progress bar (or `POST .../files/upload` if `NEXT_PUBLIC_LOCAL_UPLOAD=true`).
4. Intake clicks **"Complete & Submit for Analysis"** (`POST .../complete` → `202`):
   - Previous active submissions/runs are marked `SUPERSEDED`; application moves `DRAFT -> SUBMITTED -> PROCESSING`.

### Stage 4 — Live Processing Tracker (`/applications/[id]`)
1. Application page polls `GET /api/v1/applications/{id}` and `GET /api/v1/applications/{id}/submissions` every 4 seconds.
2. **Pipeline Stepper** maps server state cleanly:
   - `ApplicationStatus.SUBMITTED` / `SubmissionStatus.RECEIVED` → *Queued for ingestion*
   - `SubmissionStatus.PROCESSING` → *Validating files, transcribing pages & extracting tables*
   - `SubmissionStatus.PROCESSED` + `AnalysisRunStatus.RUNNING` → *Classifying transactions, computing metrics, reconciling & applying policy*
   - `ApplicationStatus.FAILED` → Displays `submission.failure_code` + `failure_message` (`ERR_NO_READABLE_TEXT`, `ERR_NO_VALID_FILES`, etc.), per-file invalid badges, and **Retry Analysis** (`POST /retry`) or **Upload New Version** button.
   - `ApplicationStatus.IN_REVIEW` → Polling stops; CTA appears: **"Open Underwriter Review Cockpit"**.

### Stage 5 — Underwriter Priority Queue (`/queue`) [Role: `UNDERWRITER`, `ADMIN`]
1. Calls `GET /api/v1/applications?status=IN_REVIEW` (with optional `policy_profile_key`, `min_tier`).
2. Rows display in exact backend priority order (`Tier 4` oldest at top → `Tier 1` newest at bottom).
3. Table shows: `LOS-Ref` + Business Name, Profile, Risk Tier (`T4`..`T1`), Requested Amount (`₹`), Submission Version, Created At / Age, and **"Review Case →"** button.

### Stage 6 — Underwriter Review Cockpit (`/applications/[id]/review`) [Role: `UNDERWRITER`, `ADMIN`]
Calls `GET /api/v1/applications/{id}/review` (and lazily fetches `/transactions`, `/audit` when their tabs open):
1. **Left Rail:** Provenance block (`Sub v2 · 64d8f1a2...`, `working_capital_small v1.0.0`, `llm_model`, `prompt_versions`), run selector if older `SUPERSEDED` runs exist, and section navigation.
2. **Hero Variance Strip:** 4 high-contrast cards:
   - *Monthly Revenue:* Declared vs. Verified (`verified_monthly_revenue`) + variance badge
   - *Monthly EMIs:* Declared vs. Detected (`detected_emi_total`)
   - *Proposed FOIR:* `foir_ratio` % vs. policy `foir_max` %
   - *Banking Health:* `bounce_count`, `negative_balance_days`, `cash_deposit_ratio`
3. **Tabs:**
   - **Overview:** Monthly inflow composition chart (Operating Revenue vs. Non-Operating/Owner Capital vs. EMI outflow) + Risk Tier & `tier_reasons` rule breakdown.
   - **Findings (`N`):** Grouped/sorted `CRITICAL -> LOW`, filterable by `severity` and `source` (`RULE`, `AI`, `SYSTEM`). Each finding shows neutral title, description, structured metric values, and clickable citation chips (`[p.14]`, `[txn #42]`, `[manifest]`).
   - **Transactions:** Paginated, filterable bank statement ledger (`GET /transactions`), flagging `balance_check_ok === false` and `UNCLASSIFIED` credits.
   - **Manifest:** All detected/verified documents (`doc_type`, `page_start–page_end`, `text_method`, `extraction_status`, `type_verified` / `mismatch`), missing required documents banner, and `unknown` / `duplicate_files`.
   - **Credit Memo:** Formatted `memo_draft_markdown` (or final memo) with Copy & Print triggers.
   - **Audit:** Event timeline + verify button (`GET /applications/{id}/audit/verify`).

### Stage 7 — 1-Click Evidence Citation Verification (Right Drawer inside `/review`)
1. Clicking `[p.14]` anywhere opens the **Evidence Citation Drawer** (`GET /api/v1/applications/{id}/pages/14`) in the Right Dock without leaving the screen.
2. Drawer shows:
   - Source file name + `page_in_file` + overall `page_number` (`Page 14 of 42`)
   - `detected_type` (`BANK_STATEMENT`, `confidence: 0.96`) + `classification_method`
   - Prominent `LLM_VISION` badge (`Read verbatim via AI vision — verify digits`) whenever `text_method === "LLM_VISION"`
   - Monospace scrollable `page_text` with `[Prev p.13]` / `[Next p.15]` stepper (`[` / `]`).

### Stage 8 — Human Decision (`UNDERWRITER` only, not creator)
1. Underwriter switches Right Dock to **Decision Console**.
2. Chooses explicitly (unselected by default):
   - `APPROVED` → *"Approve & Refer for Sanction (`REFERRED_FOR_SANCTION`)"*
   - `REJECTED` → *"Reject Application (`REJECTED`)"*
3. Enters comments (live enforcement: required & char counter when `comments_required === true`).
4. Submits `POST /api/v1/applications/{id}/decision` with `{ decision, comments, analysis_run_id }`.
5. UI handles `202 ACCEPTED` by polling briefly until status changes to `REFERRED_FOR_SANCTION` or `REJECTED`, then displays the locked Final Decision Banner + Final Credit Memo (`version + 1`). If a new submission arrived meanwhile, `409 ERR_STALE_ANALYSIS` prompts a clean 1-click reload.

### Stage 9 — Global Audit Chain Verification (`/audit`) [Role: `UNDERWRITER`, `ADMIN`]
- Operator clicks **"Verify Global Hash Chain"** (`GET /api/v1/audit/verify`) or filters `from_seq`..`to_seq`.
- Displays cryptographic proof badge (`Chain Intact — N events verified`) or highlights exact `first_broken_seq` and `problem` type (`HASH_MISMATCH`, `PREV_LINK_MISMATCH`, `PAYLOAD_HASH_MISMATCH`, `SEQ_GAP`).

---

## 2. Backend Status → Frontend UI State Matrix

| Backend `ApplicationStatus` | UI Badge Color | Editable (`PATCH`)? | New Submission (`POST`)? | Retry (`POST /retry`)? | Review & Decide? | Auto-Poll? |
|---|---|---|---|---|---|---|
| `DRAFT` | Slate | Yes (`INTAKE`/`ADMIN`) | Yes (`INTAKE`/`ADMIN`) | No | No | No |
| `SUBMITTED` | Cobalt/Sky | No (frozen) | Yes (supersedes) | No | No | Yes (4s) |
| `PROCESSING` | Cobalt animated | No | Yes (supersedes) | No | No | Yes (4s) |
| `IN_REVIEW` | Amber / Tier color | No | Yes (supersedes, `D-014`) | No | Review: `UNDERWRITER`/`ADMIN`; Decide: `UNDERWRITER` (`!= created_by`) | No |
| `FAILED` | Crimson | No | Yes (re-upload) | Yes (`INTAKE`/`ADMIN`) | No | No |
| `REFERRED_FOR_SANCTION` | Emerald | No (`IMMUTABLE`) | No (`ERR_APPLICATION_IMMUTABLE`) | No | Read-only Review + Final Memo | No |
| `REJECTED` | Rose/Crimson | No (`IMMUTABLE`) | No (`ERR_APPLICATION_IMMUTABLE`) | No | Read-only Review + Final Memo | No |
