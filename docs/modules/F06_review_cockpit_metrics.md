# F06 — Underwriter Review Cockpit, Metrics & Document Manifest

| Status | Tasks | Code |
|---|---|---|
| DONE (`FE-07` & `FE-13`) | `FE-07`, `FE-13` | `src/app/(workbench)/applications/[id]/review/page.tsx`, `src/lib/review-utils.ts`, `src/components/review/{cockpit-shell,declared-vs-verified-strip,cashflow-chart,manifest-panel,tier-card,cross-doc-panel,bureau-dscr-card,ai-review-panel}.tsx` |

## 1. Purpose
Deliver the centerpiece **3-Pane Underwriter Review Cockpit** combining run provenance, the **Declared vs. Verified** financial summary, monthly cashflow analytics, Risk Tier justification, and the full **Document Manifest** (`M05`, `M08`, `M11`, `M13 §4.1`).

## 2. Responsibilities
- Load `GET /api/v1/applications/{id}/review` (with optional `?analysis_run_id=` URL param) and `GET /api/v1/applications/{id}/metrics`.
- Render the 3-pane workspace: Left Rail (navigation + provenance), Center Stage (Hero Strip + Overview/Findings/Ledger/Manifest/Memo/Audit tabs), Right Sticky Dock (Decision Console / Evidence Citation Drawer toggle).
- Display `tier_reasons` cleanly mapped to policy rule IDs and triggered finding severity floors.
- Display `manifest` documents (`doc_type`, `page_start–page_end`, `text_method`, `extraction_status`, `type_verified`, `mismatch`), `missing_required_documents`, `duplicate_files`, and `unclassified_pages`.
- Provide modular extension slots for Phase 2–3 metrics (`gst_to_bank_ratio`, `itr_to_gst_annual_ratio`, `dscr`, `bureau_max_dpd_12m`).

Out of scope: detailed transaction filtering (`F08`), findings list/page viewer internals (`F07`), decision mutation (`F09`).

## 3. UI & Component Design
- **Top Case Bar:** `← Queue` link, Business Name + Applicant Name, `external_ref` copy pill, Risk Tier Badge (`T1`..`T4` color + label), `ApplicationStatus` pill, plus subtle `"System Degradation Indicator"` warning ribbon if `FND_SYS_*` findings exist (`R-12`).
- **Left Provenance Rail (220px):**
  - Section Jump Nav with live counts: `Overview`, `Findings (N)`, `Transactions (N)`, `Manifest (Docs)`, `Credit Memo`, `Audit`.
  - **Provenance Stamp Card:** Submission `v{N}` + `set_checksum[:12]`, Policy link `working_capital_small v1.0.0` (deep-links to `/policies/{key}?version=...`), `llm_provider / llm_model`, `prompt_versions` tooltip.
  - **Analysis Run Selector:** Switch between current run (`AWAITING_DECISION` / `COMPLETED`) and any earlier `SUPERSEDED` run via `?analysis_run_id=`.
- **Hero Declared-vs-Verified Strip (4 KPI Cards):**
  1. **Monthly Operating Revenue:** Declared (`declared_monthly_revenue`) vs. Verified (`verified_monthly_revenue`), displaying backend delta pill + direction (`-37.5%` Amber/Crimson vs. `+12%` Emerald).
  2. **Monthly Debt / EMIs:** Declared (`declared_existing_emi_total`) vs. Detected Bank EMIs (`detected_emi_total`, or bureau Phase 3) + Proposed Loan EMI (`proposed_emi`).
  3. **FOIR vs. Policy Limit:** `foir_ratio` (`61.2%`) alongside profile `limits.foir_max` (`50.0%`) with clear `Within Policy` / `Exceeds Policy` badge (or `Not Computable` if `foir_ratio === null`).
  4. **Banking Hygiene & Quality:** `bounce_count`, `negative_balance_days`, `cash_deposit_ratio` (`%`), and **Vision Pages** count (clicking opens Manifest / Vision filter).
- **Overview Tab — Monthly Cashflow & Composition Chart (`Recharts`):**
  - Grouped/stacked bar chart over `window_months`: Operating Credits (`OPERATING_REVENUE`) vs. Non-Operating / Owner Capital (`OWNER_CAPITAL` + `LOAN_DISBURSAL` + `UNCLASSIFIED`) vs. EMI Outflows (`EMI_REPAYMENT`). Custom tooltip displays exact string-formatted `₹` values.
  - **Tier Rationale Card:** Shows `risk_tier` (`1–4`), top drivers (`SEVERITY`, `RULE`, `SYSTEM_FLOOR`), and links to the policy profile rules.
- **Manifest Tab:**
  - **Missing Required Documents Alert (`D-007`):** High-visibility Amber/Crimson banner listing each `missing_required_documents` entry (`"Missing Mandatory: GST_RETURN (HIGH)"`) so reviewers know *immediately* what is absent.
  - **Documents Table:** `doc_type`, `source_filename`, page range `[p.1–p.18]` (clickable into Evidence Drawer!), `text_method` (`PDF_TEXT` / `LLM_VISION` / `MIXED`), `extraction_status` (`EXTRACTED`, `PARTIAL`, `FAILED`, `SKIPPED`), `type_verified` (`Matched` / `WHOLE_FILE Mismatch` / `Extra Document Detected` — `D-042`), confidence.
  - Collapsible notices for `duplicate_files` and `unclassified_pages` (`UNKNOWN`).

## 4. API & State Wiring
- `useReviewPackage(appId, runId?)`: `GET /api/proxy/applications/${appId}/review` (`?analysis_run_id=...`).
- `useApplicationMetrics(appId, runId?)`: `GET /api/proxy/applications/${appId}/metrics`.
- URL query state (`?tab=overview&runId=...&page=...`) synced via Next.js `useSearchParams` / `router.replace(..., { scroll: false })`.

## 5. Configuration
None. Accessible to `UNDERWRITER` and `ADMIN` (`403` blocked for `INTAKE`).

## 6. Edge Cases
- `foir_ratio === null` (zero verified revenue, `FND_POL_INCOME_NOT_COMPUTABLE`) → card displays `"Not Computable"` with Crimson badge rather than `0%` or `NaN`.
- Statement excluded as duplicate (`extraction_status === "SKIPPED"`, `D-044` / `D-048`) → Manifest marks row `Skipped (Duplicate Statement — excluded from totals)` so underwriter understands why transaction count didn't double.
- Viewing a `SUPERSEDED` historic `?analysis_run_id=...` → top amber banner: `"Viewing Superseded Analysis Run — Switch to Current Run to decide."`

## 7. Tests & Acceptance (`FE-07`, `FE-13`)
- MSW unit tests cover: Tier 1 clean pack, Tier 4 degraded `FND_SYS_*` pack, `foir_ratio: null` zero-revenue pack, missing required doc banner, `WHOLE_FILE` type mismatch row, and URL `?runId=` switching.

## 8. Dependencies
`F01`–`F05`, backend `M05`, `M08`, `M11`, `M13` (`/review`, `/metrics`, `/manifest`).
