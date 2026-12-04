# RULES.md — Mandatory Frontend Rules

> These rules apply to **every** AI agent and developer working on the LoanLens Frontend (`D:\financial ai frontend`). They enforce the backend's core governance principles (`d:\Financial AI\docs\RULES.md`) at the UI layer. If a user instruction in the current conversation conflicts with a rule here, follow the user and record the exception in [PROGRESS.md](PROGRESS.md).

---

## A. Orientation & Process

- **FR-01 — Read before you write.** At the start of every session read [README.md](README.md), this file, and [PROGRESS.md](PROGRESS.md). Before implementing a feature module, read its spec in [modules/](modules/), plus [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) and [API_CONTRACT.md](API_CONTRACT.md).
- **FR-02 — One task at a time.** Work strictly on the task marked **NEXT** in [PROGRESS.md](PROGRESS.md) (or the task the user explicitly picks). Do not start a second task until the first passes verification or is explicitly parked.
- **FR-03 — Frontend docs and backend API must agree.** Never invent endpoints, status codes, enums, finding codes, or JSON fields. Compare against [API_CONTRACT.md](API_CONTRACT.md) and `d:\Financial AI\docs\API_SPEC.md`. If you find a mismatch or missing backend endpoint, stop, tell the user, and log it in [PROGRESS.md](PROGRESS.md).
- **FR-04 — Verify, don't assume.** Before reporting a screen, hook, form validation, or build as complete, run `typecheck`, `lint`, and tests (`vitest` / `playwright` where applicable) after your final edit and report exact counts.
- **FR-05 — Ask before product/UX trade-offs.** Anything altering underwriting workflows, credit threshold presentation, mandatory comment enforcement, role visibility, or data retention is a user decision. Ask and record it in [DECISIONS.md](DECISIONS.md).
- **FR-06 — Small, reviewable changes.** Implement cleanly without adding bloated UI libraries or speculative abstractions outside the current task's acceptance criteria.

---

## B. Credit Integrity & Financial UI Principles (mirrors Backend R-09..R-15)

- **FR-07 — Zero float arithmetic on money or ratios (mirrors R-09).**
  - FastAPI sends and expects all money (`"1500000.00"`) and ratio (`"0.452000"`) values as **strings**.
  - Never compute totals, EMIs, FOIR, differences, or thresholds using JavaScript `Number` / `parseFloat()` arithmetic (`+`, `-`, `*`, `/`) that can introduce binary floating-point drift (`0.1 + 0.2 !== 0.3`).
  - Format currency (`formatINR`) and percentages (`formatRatioPercent`) directly via string parsing/splitting (or `decimal.js` strictly for read-only visual variance strings if an endpoint does not pre-compute the delta). Chart series passed to Recharts use pre-rounded display values while preserving raw strings in tooltips and tables.
- **FR-08 — Every finding must link to evidence (mirrors R-10).** Every finding card and transaction row carrying `page_number` / `citations` MUST render an interactive trigger opening the Evidence Citation Drawer (`GET /applications/{id}/pages/{page_number}`). Absence-based citations (`field: "manifest"`, `field: "submission_files"`) must clearly display the referenced section instead of a broken page link.
- **FR-09 — Neutral human-decides ergonomics (mirrors R-11 & D-012).**
  - Every case reaches a human reviewer regardless of risk tier (Tier 1 still shows the full Decision Dock).
  - Decision controls MUST NOT pre-select `APPROVED` or `REJECTED`, MUST NOT use persuasive visual bias ("Quick Approve!", "Recommended Outcome"), and MUST visually disable confirmation until `decision` is explicitly chosen and `comments` satisfy `comments_required`.
  - Disable decision submission and show a clear explanation if `reviewer.id === application.created_by` or `reviewer.role !== "UNDERWRITER"`.
- **FR-10 — Fail towards visibility (mirrors R-12).** If an analysis run has `FND_SYS_*` system findings (`FND_SYS_POLICY_UNAVAILABLE`, `FND_SYS_CLASSIFIER_DEGRADED`, etc.) or `LLM_VISION` transcribed pages, surface prominent neutral caution banners — never hide degraded analysis states behind generic "Completed" badges.
- **FR-11 — Show policy & model provenance (mirrors R-13 & R-14).** Every review screen must display `policy_profile_key`, `policy_version`, submission `version_no` + `set_checksum` (shortened with copy-full), and `llm_provider` / `llm_model`.
- **FR-12 — Neutral objective UI copy (mirrors R-15).** Never label findings or status tags with accusatory terms like "Fraud", "Fake", "Cheating", or "Liar". Use backend-aligned terminology: `"High-risk indicator"`, `"Declared vs. verified variance"`, `"Unverified inflow"`, `"Document type mismatch"`, `"Balance validation failed"`.

---

## C. Security, Auth & Untrusted Content (mirrors Backend R-16..R-19)

- **FR-13 — Never expose `X-API-Key` in browser storage, URLs, or telemetry (mirrors R-16).**
  - Store the authenticated reviewer's API key only inside an encrypted `HttpOnly`, `SameSite=Lax` cookie managed by Next.js BFF Route Handlers (`/api/auth/*`, `/api/proxy/*`).
  - Never persist API keys in `localStorage`, `sessionStorage`, query strings, `console.log`, or React Query devtools snapshots.
  - One-time plaintext keys shown in `/admin/reviewers` (`create` / `rotate-key`) must live only in ephemeral modal component state and be cleared on modal close.
- **FR-14 — Synthetic environment guard & untrusted PDF text (mirrors R-17 & R-18).**
  - Show a persistent subtle top strip (`Synthetic Evaluation Mode — Do not upload real borrower PII`) unless explicitly configured as hardened production (`NEXT_PUBLIC_ENV_MODE=production`).
  - Render `page_text`, transaction `narration`, borrower names, and `content_markdown` safely via escaped React text nodes or sanitized `react-markdown` without raw HTML (`rehype-raw` disabled, no `dangerouslySetInnerHTML`).
- **FR-15 — No destructive client-side assumptions (mirrors R-19).** Never expose "Delete Application" or "Delete Audit Event" buttons (neither exists; audit ledger and storage objects are immutable). File removal (`DELETE .../files/{file_id}`) is allowed strictly on `PENDING_UPLOAD` submissions and must clearly clarify `"Remove from this draft submission"` (original uploaded bytes remain archived in storage per backend policy).

---

## D. Git & Handoff Hygiene (mirrors Backend R-20, R-21, R-26)

- **FR-16 — Agents never commit or push (mirrors R-20).** Do not run `git commit`, `git push`, `git merge`, `git rebase`, `git reset --hard`, or `git clean`. Only run read-only `git status` / `git diff` / `git log`.
- **FR-17 — Don't touch unrelated files (mirrors R-21).** Only modify files belonging to the active task; list any extraneous files for the user.
- **FR-18 — Update `PROGRESS.md` before finishing (mirrors R-26).** Record completed modules/files, exact check & test counts, any new open questions, and the updated `NEXT` task.
