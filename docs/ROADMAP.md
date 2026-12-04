# ROADMAP.md — Frontend Phases, Tasks and Acceptance Criteria

> Tasks `FE-01`..`FE-13` match the modular structure of `d:\Financial AI\docs\ROADMAP.md`. A task is `DONE` only when `typecheck`, `lint`, `vitest` (and Playwright E2E where applicable) pass and [PROGRESS.md](PROGRESS.md) is updated (`FR-04`, `FR-18`).
> Sizes: S (≤1 day), M (2–4 days), L (1–2 weeks).

---

## Phase FE-0 — Foundation, BFF Auth & Design System
**Execution order:** `FE-01` → `FE-02` → `FE-03`

### FE-01 Scaffold Next.js App, Design System Tokens & Test Harness (M) — F01
- Initialize Next.js 15 (App Router, TypeScript `strict: true`), Tailwind CSS v4, shadcn/ui base primitives, `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`), and CSS custom properties from [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
- Implement pure modules: `src/lib/types.ts` ([TYPE_MODELS.md](TYPE_MODELS.md)), `src/lib/errors.ts` (`ApiError`), `src/lib/format.ts` (`formatINR` string-only Indian 2-2-3 formatting, `formatRatioPercent`, `shortUuid`, `formatUtc`), `src/lib/schemas.ts` (PAN/GSTIN & Decimal string Zod schemas).
- Set up Vitest + React Testing Library + MSW + Playwright configs and ESLint/Prettier rules.
- **AC:** `typecheck`, `lint`, `vitest` pass; table-driven tests verify `formatINR` on 0, negatives, paise decimals, and 18-digit INR amounts (`"9999999999999999.99"`) with zero float drift (`FR-07`).

### FE-02 BFF Auth Proxy, Role Guards & Command Shell (M) — F01, F02
- Implement `/api/auth/login`, `/api/auth/logout`, `/api/auth/session` using AES-GCM sealed `HttpOnly` cookie `ll_session` and `/api/proxy/[...path]` forwarding `X-API-Key` to `FASTAPI_INTERNAL_URL`.
- Build `/login` screen, `AppShell` (role-aware collapsible sidebar, synthetic-mode banner, `/ready` status dot, reviewer badge), and `⌘K` Command Palette (`LOS-ref`, business name, or direct UUID jump).
- **AC:** No `ll_...` key ever touches `localStorage`, sessionStorage, or query strings; role guard blocks disallowed nav/routes cleanly; MSW tests verify `401`/`403` invalid-key and auto-logout redirects.

### FE-03 Policy Profiles Explorer (S) — F03
- Build `/policies` and `/policies/[key]` consuming `GET /policies` and `GET /policies/{key}` (`?version=`).
- Render ticket range (`₹`), tenure range, required documents table (with `severity_if_missing`), limits (`foir_max`, `cash_deposit_ratio_max`, etc.), tolerances, severity overrides, and declarative rules cleanly.
- **AC:** Renders active profiles (`working_capital_small`, `term_loan_mid`); `404 ERR_NOT_FOUND` shows friendly recovery state; MSW unit tests pass.

---

## Phase FE-1 — Workqueue, Application Intake & Dual-Mode Submission Studio
**Execution order:** `FE-04` → `FE-05` → `FE-06`

### FE-04 Applications Directory & Priority Workqueue (M) — F04
- Build `/queue` (default for `UNDERWRITER`) and `/applications` backed by `GET /applications`.
- Segmented tabs (`IN_REVIEW`, `PROCESSING`, `DRAFT`, `Decided`, `FAILED`, `All`), policy profile & `min_tier` filters, cursor pagination ("Load more"), and automatic 4s polling when any row is `SUBMITTED` or `PROCESSING`.
- Strict preservation of backend `IN_REVIEW` sort (`risk_tier DESC, created_at ASC`); 1-click Retry button (`POST /applications/{id}/retry`) on `FAILED` apps for `INTAKE`/`ADMIN`.
- **AC:** `INTAKE` scoped view works; `IN_REVIEW` never client-resorted; Retry transitions row to `PROCESSING` and resumes polling.

### FE-05 Create Application & Draft Editor (M) — F04
- Build `/applications/new` (`POST /applications`) and inline Draft Edit panel on `/applications/[id]` (`PATCH /applications/{id}`).
- Dynamic Profile Guardrail Card updates ticket `min..max` and tenure `min..max` live as `policy_profile_key` changes; client Zod validates PAN/GSTIN consistency while binding `422 ERR_TICKET_OUT_OF_RANGE`, `ERR_VALIDATION`, and `409 ERR_DUPLICATE_EXTERNAL_REF` directly to fields.
- **AC:** Money/ratios sent strictly as strings; `PATCH` disabled outside `DRAFT`; tests cover all validation & server error bindings.

### FE-06 Dual-Mode Submission & Carry-Forward Studio (L) — F05
- Build `/applications/[id]/submit` + Live Processing Stepper on `/applications/[id]`.
- Open submission (`POST /submissions`), optional **Carry Forward** selector (`carry_forward_from_submission_id`), combined unlabelled PDF dropzone + profile-driven labelled checklist (PDF, JPEG, PNG).
- Direct S3/MinIO presigned upload (`POST .../files/presigned-url` → upload with progress) + automatic multipart `/files/upload` mode when local dev toggle enabled; `DELETE .../files/{file_id}` while open; `POST .../complete`.
- Surface per-file (`ERR_FILE_INVALID`, `ERR_FILE_ENCRYPTED`, `ERR_IMAGE_TOO_SMALL`, etc.) and per-submission failure codes (`ERR_NO_READABLE_TEXT`, `ERR_NO_VALID_FILES`) clearly with Retry / New Version actions.
- **AC:** Combined, one-by-one, mixed, and carry-forward + delete flows verified in Vitest/MSW and Playwright; handles `409 ERR_UPLOAD_NOT_FOUND` and `ERR_NO_FILES`.

---

## Phase FE-2 — Underwriter Review Cockpit, Citations & Decisions
**Execution order:** `FE-07` → `FE-08` → `FE-09` → `FE-10`

### FE-07 Underwriter Review Cockpit, Hero Variance & Document Manifest (L) — F06
- Build 3-pane `/applications/[id]/review` layout (`GET /applications/{id}/review`, `/manifest`, `/metrics`, URL-synced `?tab=&page=&runId=`).
- Left rail: run provenance (`set_checksum`, `policy_version`, `llm_provider`, `llm_model`), version/run selector, section jump nav.
- Center stage: Hero Declared-vs-Verified KPI strip (Monthly Revenue, Existing/Detected EMIs, FOIR vs. `foir_max`, Bounces/Vision pages), Recharts monthly cashflow breakdown, Risk Tier + `tier_reasons`, and Document Manifest tab (missing required docs alert, `type_verified`, `WHOLE_FILE`/`EXTRA_DOCUMENT` mismatch badges, `duplicate_files`).
- **AC:** Zero float calculations on KPIs; missing documents and `LLM_VISION` counts stand out immediately; MSW tests cover empty months & Tier 4 runs.

### FE-08 Findings Explorer & Slide-Over Citation Page Inspector (L) — F07
- Findings panel (`GET /applications/{id}/findings`, sorted `CRITICAL -> LOW`, filterable by `severity` and `source`: `RULE`, `AI`, `SYSTEM`).
- Right-docked Evidence Citation Inspector (`GET /applications/{id}/pages/{page_number}`): shows escaped `<pre>` `page_text`, `source_filename`, `page_in_file`, `detected_type` + `confidence`, prominent `LLM_VISION` badge when `text_method === "LLM_VISION"`, and `[` / `]` adjacent page stepping.
- **AC:** Every finding citation renders either clickable page chips (opening exact page in Evidence Drawer without scroll loss) or field chip (`manifest`); `j`/`k` keyboard navigation works.

### FE-09 Bank Transactions Ledger Explorer (M) — F08
- Build Transactions tab inside `/review` (`GET /applications/{id}/transactions`) with TanStack Table v8: filter by `category` (`TxnCategory`), `direction`, date `from`/`to`, highlight `balance_check_ok === false` and `UNCLASSIFIED`, show `rule_tags`, and click `p.{page_number}` straight into Evidence Drawer.
- **AC:** Server-filterable, paginated, right-aligned INR formatting, balance-check failure rows flagged neutrally (`FR-12`).

### FE-10 Human Decision Dock & Credit Memo Viewer (M) — F09
- Sticky Right Decision Console (`POST /applications/{id}/decision`) + Credit Memo tab (`GET /applications/{id}/memo`).
- Strict `FR-09` guardrails: unselected `APPROVED` / `REJECTED` cards, Segregation-of-Duties check (`created_by === session.id` or non-`UNDERWRITER`), mandatory comment gate when `comments_required === true`, `analysis_run_id` lock + `409 ERR_STALE_ANALYSIS` recovery dialog, `202` completion polling until `REFERRED_FOR_SANCTION`/`REJECTED`.
- Safe `react-markdown` Credit Memo viewer (`version`, `content_hash`) + Copy Markdown + Print/Save PDF stylesheet.
- **AC:** E2E Playwright tests verify Approve, Reject, comments-required `422` block, SoD block, and stale-run conflict recovery.

---

## Phase FE-3 — Audit Verification, Admin & Phase-2/3 Extension Readiness
**Execution order:** `FE-11` → `FE-12` → `FE-13`

### FE-11 Audit Timeline & Cryptographic Hash-Chain Verifier (M) — F10
- Build Application Audit tab (`GET /applications/{id}/audit`, `/audit/verify`) and Global Audit Console `/audit` (`GET /audit/verify?from_seq=&to_seq=`).
- Render append-only audit timeline (`APPLICATION_CREATED`, `SUBMISSION_RECEIVED`, `ANALYSIS_COMPLETED`, `DECISION_RECORDED`, etc.) and cryptographic chain integrity verifier pinpointing exact `first_broken_seq` + `problem` code (`HASH_MISMATCH`, `PREV_LINK_MISMATCH`, `PAYLOAD_HASH_MISMATCH`, `SEQ_GAP`).
- **AC:** Both intact and tampered chain scenarios tested via MSW & Playwright.

### FE-12 Admin Reviewer & API Key Management (S) — F02
- Build `/admin/reviewers` (`ADMIN` only) backed by `/api/v1/admin/reviewers`, `POST`, `rotate-key`, `deactivate`.
- One-time plaintext `ll_...` key dialog requiring copy confirmation before close; wipes key from state immediately (`FD-013`).
- **AC:** Create, rotate, deactivate, and non-admin `403` guard tested cleanly.

### FE-13 End-to-End Polish, Accessibility & Phase-2/3 Cross-Doc Panels (M) — F06, F07
- Complete Playwright golden-path suite across all 3 roles + keyboard-only navigation audit (`FR-04`, `FSC-8`).
- Add modular tabs/panels inside Review Cockpit (`GST Monthly vs. Bank` & `ITR vs. GST` cross-checks, `Bureau / DSCR` card, `AI Review` qualitative quotes) wired seamlessly as backend Phases 2–3 populate those `metric_key`s and `FND_*` codes (`FND_XDOC_*`, `FND_POL_DSCR_BELOW_MIN`, `FND_POL_BUREAU_DPD`).
- **AC:** Zero Lighthouse accessibility regressions, zero console errors in Playwright E2E, full Phases 1–3 compatibility.
