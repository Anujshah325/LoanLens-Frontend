# GLOSSARY.md — Shared Domain & UI Vocabulary

> Mirrors `d:\Financial AI\docs\GLOSSARY.md` and adds frontend UI concepts. Use these exact terms in UI labels, tooltips, and code (`CODING_STANDARDS §3`).

## Credit & Backend Terms Shown in the UI
- **Application (`loan_applications`):** One loan request with borrower-declared figures and a selected `policy_profile_key`.
- **Submission (`submissions`):** One immutable version (`v1`, `v2`, …) of the borrower's uploaded document pack. Uploading a new version supersedes non-terminal older submissions and analysis runs (`D-013`, `D-014`).
- **Carry Forward:** Opening a new submission pre-populated by reference with valid files from an earlier submission so only missing/replacement files need uploading (`D-031`).
- **Combined PDF vs. Labelled Files (`D-031`):** Either one unlabelled PDF split automatically by LoanLens, or individual PDF/JPEG/PNG files tagged with a `declared_doc_type` (verified by LoanLens). Both may be mixed in one submission.
- **Manifest:** The structured inventory of detected documents (`doc_type`, `page_start..page_end`, `extraction_status`, `type_verified`), plus `missing_required_documents` and `unknown` / `duplicate_files`.
- **`LLM_VISION` vs. `PDF_TEXT`:** How page text was read. `LLM_VISION` means an AI model transcribed an image or scan verbatim (`D-032`) — surfaced with an amber verification badge in the UI.
- **Verified Monthly Revenue:** Deterministic monthly average of bank credits classified as `OPERATING_REVENUE` (excludes `OWNER_CAPITAL`, `LOAN_DISBURSAL`, `SELF_TRANSFER`, and `UNCLASSIFIED`).
- **FOIR (Fixed Obligation to Income Ratio):** `(existing_emi_used + proposed_emi) / verified_monthly_revenue`, where `existing_emi_used` conservatively takes the maximum of declared, bank-detected, and bureau EMIs (`D-030`).
- **DSCR (Debt Service Coverage Ratio):** Operating cash profit / annual debt service (Phase 3).
- **Round-Tripping:** Credits returned to the same/related counterparty within a short window with matching amounts, inflating gross bank turnover.
- **Risk Tier (`1`..`4`):** Policy-assigned priority level (`1 = lowest`, `4 = highest`). Sets queue sort order (`4` oldest first) and mandatory comment requirements, **never** skips human review (`D-012`).
- **Referred for Sanction (`REFERRED_FOR_SANCTION`):** Final status when an `UNDERWRITER` submits `APPROVED` — hands the case to the lender's sanction system (`D-009`).
- **Segregation of Duties (`SoD`):** The authenticated `UNDERWRITER` deciding a case cannot be the `reviewer_id` who created it (`D-024`).
- **Audit Ledger / Hash Chain:** Append-only sequence (`audit_events`) where every row links to `prev_hash` and computes `self_hash = SHA-256(...)`; verified via `/audit/verify`.

## Frontend UI Terms
- **BFF Proxy (`/api/proxy/*`):** Next.js server-side Route Handler forwarding browser requests with the `X-API-Key` unpacked from an encrypted `HttpOnly` cookie.
- **Underwriter Review Cockpit (`/applications/[id]/review`):** The 3-pane workspace uniting Hero KPIs, Tabs (Overview, Findings, Ledger, Manifest, Memo, Audit), and Sticky Right Dock.
- **Evidence Citation Drawer:** Right-docked viewer triggered by clicking any `[p.{n}]` chip, loading `GET /applications/{id}/pages/{n}` without navigating away.
- **Decision Dock:** Sticky human decision form enforcing unselected default state, `analysis_run_id` lock, and mandatory comment rules.
