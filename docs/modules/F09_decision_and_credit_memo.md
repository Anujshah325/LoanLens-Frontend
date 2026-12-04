# F09 — Human Decision Dock & Credit Memo Viewer

| Status | Tasks | Code |
|---|---|---|
| DONE (`2026-12-04`) | `FE-10` | `src/components/review/{decision-dock,credit-memo-viewer,stale-run-dialog}.tsx`, `src/lib/{types,queries}.ts` |

## 1. Purpose
Enforce LoanLens's core human-in-the-loop governance (`R-11`, `D-009`, `D-012`, `D-024`, `M13`): capture authenticated underwriter decisions (`APPROVED` → `REFERRED_FOR_SANCTION`, `REJECTED` → `REJECTED`), validate comments and Segregation of Duties, recover gracefully from stale analysis conflicts, and present the reproducible deterministic Markdown **Credit Memo**.

## 2. Responsibilities
- Render Sticky Decision Dock in `/applications/[id]/review` for eligible `IN_REVIEW` applications.
- Strictly enforce neutral choice UX (unselected default, explicit `APPROVED` vs `REJECTED` radio cards, confirmation modal for terminal action).
- Enforce Segregation of Duties (`reviewer.role === "UNDERWRITER"` and `reviewer.id !== application.created_by`) and `comments_required` policy gate before submission.
- Lock `analysis_run_id` onto the payload and handle `409 ERR_STALE_ANALYSIS` cleanly.
- Poll application status after `202 Accepted` until `REFERRED_FOR_SANCTION` or `REJECTED` settles, then display Final Decision Banner + updated Credit Memo.
- Render Draft (`AWAITING_DECISION`) and Final (`COMPLETED`) Credit Memos safely (`GET /memo`) with print stylesheet (`@media print`).

Out of scope: editing memo text directly in browser (memos are deterministic reproducible artifacts stamped with `content_hash`, `M13 §4.3`).

## 3. UI & Component Design
- **Decision Dock (`decision-dock.tsx`):**
  - **Eligibility States:**
    - If `application.status` is `REFERRED_FOR_SANCTION` or `REJECTED`: show locked **Final Decision Summary Card** (`decision`, `reviewer_id`, `decided_at`, comments) — form hidden!
    - If `reviewer.role === "ADMIN"`: show neutral info notice `"Admin view — Decisions can only be submitted by an Underwriter (API_SPEC §1)."`.
    - If `reviewer.id === application.created_by`: show Segregation-of-Duties notice `"Segregation of Duties: The creator of this application cannot record its credit decision (D-024)."`.
    - If viewing a `SUPERSEDED` run (`?runId=` != current): disable dock with `"Switch to Current Analysis Run to decide"`.
  - **Active Form (`UNDERWRITER`, `IN_REVIEW`, eligible):**
    - Two side-by-side **unselected** radio cards (`FR-09`):
      - `Approve → Refer for Sanction` (`APPROVED`)
      - `Reject Application` (`REJECTED`)
    - **Comments Textarea (`maxLength: 2000`):** Shows live `N / 2000` counter + badge `"Comments Required (Tier ≥ N policy)"` when `comments_required === true`. Trims whitespace on check.
    - **Submit CTA:** Opens brief neutral **Final Decision Confirmation Modal** (*"This decision is final and immutable (`D-009`). Submission records an audit event tied to Analysis Run `{runId[:8]}` and Credit Memo."*) before firing `POST /decision`.
- **Credit Memo Viewer (`credit-memo-viewer.tsx`):**
  - Header: Version pill (`Draft v1` / `Final v2`), SHA-256 `content_hash[:12]` copyable pill, `generated_at` UTC, **"Copy Markdown"** and **"Print / Export PDF"** (`window.print()`) buttons.
  - Body: Rendered inside a crisp paper-like card (`max-w-[780px]`) using `react-markdown` + `remark-gfm` with raw HTML **disabled** (`FR-14`). Dedicated `@media print` CSS hides app shell, sidebars, and buttons, printing only the clean memo.

## 4. API & State Wiring
- Mutation `useSubmitDecision(appId)`: `POST /api/proxy/applications/${appId}/decision` `{ decision, comments, analysis_run_id }`.
- On `202`: enter `decidingPolling = true`, polling `GET /api/proxy/applications/${appId}` every `1500ms` until `status === "REFERRED_FOR_SANCTION" || status === "REJECTED"`, then invalidate `['applications']`, `['review', appId]`, `['memo', appId]`, and `['audit', appId]`.

## 5. Configuration
None (`comments_required` boolean arrives dynamically from `GET /applications/{id}/review`).

## 6. Edge Cases
- Concurrent new submission uploaded right before underwriter clicks Submit (`M13 §6`): `POST /decision` returns `409 ERR_STALE_ANALYSIS` → show `<StaleRunDialog />` explaining a newer submission superseded this run and offering **"Reload Latest Review Package"**.
- Decision 202 returned, then a new submission arrives milliseconds later before Celery resume runs (`M13 §6` race): polling detects application status reverted to `PROCESSING` instead of terminal → display clear toast/banner `"A newer submission arrived and superseded this analysis before the decision finalized"` and route back to live tracker!
- `422 ERR_COMMENTS_REQUIRED` from backend → focus comment textarea and display exact server error message.

## 7. Tests & Acceptance (`FE-10`)
- Vitest + MSW tests cover: no default radio checked, `ADMIN` & `creator === reviewer` blocked states, mandatory comments check when `comments_required === true`, `409 ERR_STALE_ANALYSIS` recovery dialog, `202 -> polling -> REFERRED_FOR_SANCTION` transition, and Markdown XSS sanitization check (`<img src=x onerror=...>` neutralized).
- Playwright E2E verifies full Approve & Reject flows plus print view render.

## 8. Dependencies
`F01`, `F02`, `F06`, backend `M12` & `M13` (`/decision`, `/memo`).
