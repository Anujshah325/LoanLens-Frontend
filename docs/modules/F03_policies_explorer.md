# F03 — Policy Profiles Explorer

| Status | Tasks | Code |
|---|---|---|
| DONE (`FE-03`) | `FE-03` | `src/app/(workbench)/policies/page.tsx`, `src/app/(workbench)/policies/[key]/page.tsx`, `src/components/policies/{policy-guardrail-summary,policy-detail-view}.tsx`, `src/lib/policy-utils.ts` |

## 1. Purpose
Let Intake Ops, Underwriters, and Admins inspect active lender-configured policy profiles (`working_capital_small`, `term_loan_mid`, etc.) — ticket/tenure bounds, required documents, FOIR/metric limits, declarative tier rules, and exact YAML content hashes (`R-13`, `M11`).

## 2. Responsibilities
- List all active policy profiles (`GET /api/v1/policies`).
- Display structured read-only rule breakdown (`GET /api/v1/policies/{profile_key}?version=`) alongside policy metadata (`version`, `content_hash`, `loaded_at`).
- Provide reusable `<PolicyGuardrailSummary />` widget embedded inside New Application intake (`F04`) and Submission Checklist (`F05`).

Out of scope: editing/creating YAML profiles in the UI (policy profiles live in versioned git YAML files synced on backend startup — `R-13`, `M11`).

## 3. UI & Component Design
- **Profiles Index (`/policies`):** Card grid showing `name`, `profile_key` (monospace pill), active `version`, `ticket_size.min – max` (`₹`), `tenure_months.min – max`, `required_documents` badge count, and **"Inspect Rules →"**.
- **Profile Detail (`/policies/[key]`):**
  - Header: `name`, `profile_key@version`, full SHA-256 `content_hash` copy pill, optional `?version=` banner if inspecting an older snapshot linked from an `AnalysisRun`.
  - Section 1 **Product Bounds:** Ticket size (`₹`), Tenure (months), Default annual interest rate (`%`).
  - Section 2 **Required Documents Table:** `doc_type`, `required` (`Mandatory` / `Optional`), `severity_if_missing` badge (`HIGH` / `CRITICAL` / `MEDIUM`).
  - Section 3 **Financial Limits & Tolerances:** Key-value table formatting `foir_max`, `foir_critical`, `non_operating_credit_ratio_max`, `cash_deposit_ratio_max`, `count_cash_deposits_as_revenue` toggle badge, `bounce_count_medium/high`, `declared_revenue_pct`.
  - Section 4 **Declarative Tier Rules & Review SLAs:** Lists every `rule_id` (`R_FOIR_CRITICAL`, etc.) in plain English (`metric`/`finding` + `operator` + `threshold` -> `tier_floor`), plus `review.comments_required_from_tier` and `review.sla_hours_by_tier` (`12h`..`72h`).

## 4. API & State Wiring
- `usePolicies()`: `GET /api/proxy/policies` (`staleTime: 5 * 60_000` since profiles only change on deploy/sync).
- `usePolicyDetail(key, version?)`: `GET /api/proxy/policies/${key}` (`?version=...`).

## 5. Configuration
None. Read-only for all 3 authenticated roles (`ADMIN`, `UNDERWRITER`, `INTAKE`).

## 6. Edge Cases
- `404 ERR_NOT_FOUND` on unknown `profile_key` or `version` (`D-034`) → clean "Policy Profile Not Found" card linking back to `/policies`.
- Optional `?version=` support allows clicking `"working_capital_small v1.0.0"` inside the Underwriter Cockpit (`F06`) to inspect the *exact* policy snapshot pinned when that analysis run executed, even after a newer version was deployed!

## 7. Tests & Acceptance (`FE-03`)
- MSW tests verify formatting of limits (`"0.50"` → `50%`, `"200000.00"` → `₹2,00,000.00`), rule table rendering, and `404 ERR_NOT_FOUND` fallback.

## 8. Dependencies
`F01`, `F02`, backend `M11` (`GET /policies`, `GET /policies/{profile_key}`).
