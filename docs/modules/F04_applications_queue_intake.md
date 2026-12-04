# F04 — Applications Queue, Intake Form & Draft Editor

| Status | Tasks | Code |
|---|---|---|
| DONE (`FE-04` & `FE-05`) | `FE-04`, `FE-05` | `src/app/(workbench)/{queue,applications,[id],new}/page.tsx`, `src/components/applications/{applications-workqueue,application-form,application-detail-view}.tsx`, `src/lib/form-errors.ts` |

## 1. Purpose
Power the daily workqueues (`/queue`, `/applications`), application creation (`POST /applications`), `DRAFT` editing (`PATCH /applications/{id}`), live processing monitoring, and `FAILED` retries (`POST /retry`) cleanly across `INTAKE`, `UNDERWRITER`, and `ADMIN` roles (`M03`, `API_SPEC §2.2`).

## 2. Responsibilities
- Render segmented status views (`/queue` defaulting to `status=IN_REVIEW`, `/applications` defaulting to `All`).
- Preserve exact backend `IN_REVIEW` order (`risk_tier DESC, created_at ASC`), support `min_tier` + `policy_profile_key` filters + cursor pagination.
- Auto-poll applications/lists every 4s while any visible case is in `SUBMITTED` or `PROCESSING`.
- Validate declared figures + PAN/GSTIN cross-match + active policy profile bounds during creation and `DRAFT` patching.
- Provide 1-click Retry (`POST /applications/{id}/retry`) for `FAILED` cases (`INTAKE`/`ADMIN`).

Out of scope: uploading PDFs/images (`F05`), deep review & decisioning (`F06`–`F09`).

## 3. UI & Component Design
- **Priority Workqueue (`/queue`) & Directory (`/applications`):**
  - Tabs: `Needs Review (IN_REVIEW)`, `Processing (SUBMITTED + PROCESSING)`, `Drafts (DRAFT)`, `Decided (REFERRED_FOR_SANCTION / REJECTED)`, `Failed (FAILED)`.
  - `IN_REVIEW` banner pill: `"Priority Sorted: Highest Risk Tier ↓, Oldest First ↑"` (client sorting disabled on `IN_REVIEW` tab — `FSC-5`), plus subtle SLA target hint when the profile defines `review.sla_hours_by_tier`.
  - Cursor Footer: `"Showing N items"` + `"Load More"` button appending next cursor page cleanly.
- **New Application Form (`/applications/new`):**
  - **2-Column Layout:**
    - *Left (70%):* Form sections — (1) Profile & Lender Ref (`policy_profile_key`, `external_ref`), (2) Applicant & KYC (`business_name`, `applicant_name`, `declared_pan`, `declared_gstin` with auto-uppercase + real-time PAN↔GSTIN slice match hint), (3) Loan Request & Declared Financials (`requested_amount`, `requested_tenure_months`, `requested_interest_rate_annual`, `declared_monthly_revenue`, `declared_annual_turnover`, `declared_existing_emi_total`, `loan_purpose`).
    - *Right Sticky (30%):* **Live Policy Guardrail Card** from `F03` highlighting valid `ticket_size` and `tenure_months` ranges, updating error/check icons as user types!
  - Submit creates `DRAFT` and routes directly to `/applications/[id]/submit` (with secondary option `"Save Draft Only"`).
- **Application Detail Overview (`/applications/[id]`):**
  - Displays declared figures summary, **Live Pipeline Stepper** (when `SUBMITTED`/`PROCESSING`), full Submission Version History list (`v1`, `v2`…), inline **Edit Draft Drawer/Form** (`DRAFT` only), **Upload / Add Documents** CTA (`!terminal`), **Open Review Cockpit** CTA (`IN_REVIEW` / `REFERRED_FOR_SANCTION` / `REJECTED`), and **Retry Processing** CTA (`FAILED`, `INTAKE`/`ADMIN`).

## 4. API & State Wiring
- `useApplicationsList(filters)` uses TanStack `useInfiniteQuery` keyed by `['applications', 'list', filters]` with `getNextPageParam: (last) => last.next_cursor ?? undefined`.
- `useApplication(id)` polls (`refetchInterval: (q) => isTransient(q.state.data?.status) ? 4000 : false`).
- `useCreateApplication()`, `usePatchApplication(id)`, `useRetryApplication(id)` invalidate `['applications']` on success.

## 5. Configuration
`RATE_LIMIT_CREATE_APPLICATION` (`30/min` backend) — disable double-submit while mutation `isPending`.

## 6. Edge Cases
- `INTAKE` opening `/applications/{otherUserAppId}` receives `404 ERR_NOT_FOUND` → show "Application not found or inaccessible" card (`API_SPEC §1`).
- `422 ERR_TICKET_OUT_OF_RANGE` → highlight exact field (`requested_amount` or `requested_tenure_months`) with server `details.min` / `details.max`.
- `409 ERR_DUPLICATE_EXTERNAL_REF` → bind error directly onto `external_ref`.
- `PATCH` attempted after a tab submitted the application concurrently → `409 ERR_INVALID_STATE` triggers immediate `application` refetch and disables Draft editor.
- Optional rate field `requested_interest_rate_annual`: empty input submits `null` (not `""` or `"0"`).

## 7. Tests & Acceptance (`FE-04`, `FE-05`)
- Vitest/MSW tests verify: `IN_REVIEW` preserves server order, `INTAKE` hides Review/Decision buttons, PAN-GSTIN mismatch caught both client-side and via server `details.field = "declared_gstin"`, money/ratios transmitted strictly as JSON strings, `422`/`409` server errors bind to correct fields, Retry moves `FAILED -> PROCESSING`.

## 8. Dependencies
`F01`, `F02`, `F03`, backend `M03` (`/applications*`).
