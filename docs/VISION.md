# VISION.md — Frontend Mission, Users, UX Principles & Success Metrics

## 1. Mission
**Turn a 60-page MSME loan pack into a transparent, evidence-linked underwriting workspace where an underwriter can verify declared revenue, debt obligations, policy breaches, and document provenance in under 3 minutes — with zero black-box recommendations and full auditability.**

---

## 2. Target Users & Primary Workspaces

| Role (`ReviewerRole`) | Primary Job in UI | Landing Route | Restricted From |
|---|---|---|---|
| **Underwriter** (`UNDERWRITER`) | Works the tier-prioritized `IN_REVIEW` queue; compares Declared vs. Verified figures; inspects findings + page citations + bank ledger; reviews credit memo; records `APPROVED` (`REFERRED_FOR_SANCTION`) or `REJECTED`. | `/queue` | Creating/editing applications, uploading files, Admin user management; cannot decide any application they created (`D-024`). |
| **Intake Ops** (`INTAKE`) | Creates draft loan applications; validates ticket/tenure & PAN/GSTIN against active policy profiles; uploads borrower document packs (Combined PDF, Labelled files, or Mixed + Carry-Forward); retries `FAILED` runs. | `/applications` | Viewing other `INTAKE` users' applications, `/review` cockpit, `/decision`, `/audit`, `/admin`. |
| **Operations Admin** (`ADMIN`) | Oversees all applications, submissions, policy profiles, review packages, and audit verification; provisions/rotates/deactivates reviewer API keys. | `/applications` | **Submitting underwriting decisions** (`POST /decision` is restricted strictly to `UNDERWRITER`, `API_SPEC.md` §1). |

*Note: Borrowers never sign in or access LoanLens (`D-002`).*

---

## 3. Core Problems Solved by the UI

1. **Citation Friction:** In legacy credit tools, findings and source PDF pages live in disconnected tabs. LoanLens embeds a **Right-Docked Evidence Citation Inspector** so clicking `[p.14]` from any finding, metric, or transaction displays that exact page immediately alongside the review summary.
2. **Dual-Mode Upload Confusion (`D-031`):** Borrowers send either one huge unlabelled PDF or scattered individual PDFs and phone photos (JPEG/PNG). The Submission Studio separates **Combined Pack** vs. **Policy-Driven Labelled Checklist** while allowing both in one version and supporting **1-click Carry Forward** to fix a single missing document.
3. **Hidden Precision & Vision Uncertainty (`D-032`):** Numbers read by LLM vision transcription look identical to PDF text unless highlighted. The UI surfaces `LLM_VISION` badges and `balance_check_ok = false` flags immediately so underwriters verify edge rows fast.
4. **Tier Triage Blindness:** Standard alphabetical or newest-first queues bury high-risk aging files. The `IN_REVIEW` Queue visibly enforces **Risk Tier Descending, Oldest First** (`Tier 4` oldest at top).

---

## 4. UX Design Principles (aligned with Backend Rules)
1. **Evidence Next to Claim:** Every summary card and finding points to concrete backend citations (`page_number`, `transaction_id`, or `field`).
2. **Institutional Calm over Dashboard Flash:** High contrast, crisp 1px borders, tabular monospace figures (`₹15,00,000.00`), zero decorative clutter or fake AI confidence animations.
3. **Human Agency Always Visible:** No auto-decision hints, no pre-filled `APPROVED` toggles, clear explanation of Segregation of Duties and mandatory comment rules.
4. **Graceful Async Transparency:** Background Celery ingestion & LangGraph runs (`202 Accepted`) show deterministic stage timelines and auto-refresh without manual F5 hits.
5. **Strict Contract Honesty:** Every displayed figure traces cleanly to a documented FastAPI field; zero silent fallback mocks in production builds.

---

## 5. Frontend MVP Success Criteria (`FSC-1`..`FSC-8`)

| ID | Criterion | Target |
|---|---|---|
| `FSC-1` | Cold start to interactive Queue / Review page on local/prod bundle | First meaningful render < 1.5s; Lighthouse Performance ≥ 90 |
| `FSC-2` | Time from clicking a finding citation (`p.{n}`) to viewing transcribed page text | < 200ms cached / single API call without losing scroll position |
| `FSC-3` | Zero `float` precision bugs in INR money (`₹`) or ratio display across 100% of views | Tested up to 18-digit amounts (`"9999999999999999.99"`) |
| `FSC-4` | All 3 upload flows (Combined PDF, Labelled PDF/Images, Mixed + Carry Forward) | 100% functional E2E in Playwright against mocked/MinIO storage |
| `FSC-5` | `IN_REVIEW` Queue sorting consistency | Strictly preserves backend `risk_tier DESC, created_at ASC` order |
| `FSC-6` | Segregation of Duties & Stale Analysis guardrails in UI | 0 cases where creator or stale `analysis_run_id` can submit unhandled |
| `FSC-7` | Security hygiene | `X-API-Key` never readable by `document.cookie`, `localStorage`, or client logs |
| `FSC-8` | Accessibility | Full keyboard navigation (`Tab`, `⌘K`, `[`/`]`, `Esc`) + WCAG AA contrast |

---

## 6. Non-Goals for Frontend v1
- In-browser PDF editing, annotation, or redaction (read-only evidence inspection only).
- Multi-tenant lender theming/white-labelling or billing dashboards.
- Live external integrations UI (Account Aggregator consent screens, GSTN OTP flows — backend uses uploaded files only).
- Borrower self-service portal (`D-002`).
- Offline-first PWA / IndexedDB caching of borrower PII (`R-17`).
