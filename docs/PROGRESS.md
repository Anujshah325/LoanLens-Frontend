# PROGRESS.md — Frontend Live Status & Handoff Log

> **Update this file at the end of every session (`FR-18`).** Keep entries concise and factual for the next developer/agent.

---

## Snapshot
| Item | Value |
|---|---|
| Current phase | **Phase FE-2 — Underwriter Review Cockpit, Citations & Decisions** |
| **NEXT task** | **FE-09** Bank Transactions Ledger Explorer ([ROADMAP.md](ROADMAP.md#fe-09-bank-transactions-ledger-explorer-m--f08)) |
| Then | FE-10 → FE-11 → FE-12 → FE-13 |
| Verified baseline | `npm run typecheck`, `npm run lint`, `npm test` (**17 test files, 77 passed**), `npm run build` (**Next.js 15.5.29 compiled green**) (2026-12-04, after FE-08). |
| Last updated | 2026-12-04 — FE-08 completed (Findings Explorer & Evidence Citation Page Inspector) |

## In progress / handoff notes
- **FE-08 complete (`2026-12-04`):** Added `useFindings` (hydrating unfiltered initial data from `/review` while hitting `GET /applications/{id}/findings` with `?analysis_run_id=&severity=&source=`) and `usePageEvidence` (`staleTime: Infinity`, next-page `prefetchQuery`, `404` non-retried error state) in `src/lib/queries.ts`; added severity ranking/counting (`sortFindingsBySeverity`, `countFindingsBySeverity`), pure string finding value formatting (`formatFindingValue`), and injection-safe quote highlighting (`splitHighlightedQuote`) in `src/lib/review-utils.ts`; built `<CitationChip />`, `<FindingCard />`, `<FindingsPanel />` (`j`/`k` navigation + severity/source filters + overflow `+N more` citations), and `<EvidenceDrawer />` (`[p.N]`, `LLM_VISION` transcription callout, `vision_confidence`, escaped `<pre>` text + `<mark>` highlight, `[` / `]` page stepping); wired default `findings` and `pageViewer` panels into a single-instance responsive dock inside `<CockpitShell />`; added 4 new tests across `review-utils.test.ts` and `findings-evidence.test.tsx`.
- **FE-07 complete (`2026-12-04`):** Installed `recharts`, enriched `src/lib/types.ts` with `ManifestEntry`/`ManifestView`/`MetricView`/`AnalysisRunInfo`/`ReviewPackageView`, added `useReviewPackage`/`useApplicationMetrics`/`useApplicationManifest` hooks in `src/lib/queries.ts`, implemented BigInt paise `FR-07` variance math in `src/lib/review-utils.ts`, built `<DeclaredVsVerifiedStrip />`, `<CashflowChart />`, `<TierCard />`, `<ManifestPanel />`, `<CockpitShell />` (3-pane cockpit with URL `?tab=&runId=&page=` sync, `FND_SYS_*` degradation ribbon, superseded historic run banner, responsive mobile drawer, and modular slots for `FE-08`–`FE-11`), mounted `src/app/(workbench)/applications/[id]/review/page.tsx`, and added 9 unit/MSW tests (`review-utils.test.ts` + `review-cockpit.test.tsx`).
- **Note for FE-09..FE-10:** Backend `P1-12` (`/review`, `/manifest`, `/metrics`, `/findings`, `/transactions`, `/memo`, `/pages/{n}`, `/decision`) is scheduled next on the FastAPI side; build Phase FE-2 components strictly matching `API_SPEC.md` / `M13` / `TYPE_MODELS.md` with MSW tests so wiring goes live seamlessly once `P1-12` lands. Use `CockpitShell` props (`transactionsSlot`, `memoSlot`, `auditSlot`, `decisionDockSlot`) when mounting `FE-09`–`FE-11`.
- **Reminder (`FQ-1`):** `/api/auth/login` validates keys against FastAPI `GET /api/v1/auth/me` — add that endpoint on the backend before live browser sign-in against Uvicorn.
- **Playwright browsers on Windows:** Remember `C:` is space-constrained; when running `npx playwright install chromium`, set `PLAYWRIGHT_BROWSERS_PATH=D:\.cache\ms-playwright`.

---

## Open Questions / Backend Alignment Needed
| # | Question | Needed before | Default / Recommendation |
|---|---|---|---|
| `FQ-1` | Add `GET /api/v1/auth/me` on FastAPI backend returning `{ id, display_name, email, role }` for the authenticated `X-API-Key`? | `FE-02` live integration | **Yes** — required so `UNDERWRITER` and `INTAKE` users can authenticate cleanly and enforce SoD hints (`app.created_by !== me.id`). |
| `FQ-2` | Confirm S3/MinIO bucket CORS allows direct browser presigned `POST` from `http://localhost:3000` (`app/main.py` already includes `DELETE` in `allow_methods`, so Next.js BFF handles FastAPI cleanly). | `FE-06` | Use Next.js BFF `/api/proxy/*` for FastAPI + configure MinIO bucket CORS on `local/compose`; gate JPEG/PNG picker on backend `P1-15` (`NEXT_PUBLIC_IMAGES_ENABLED`). |
| `FQ-3` | Add optional `GET /api/v1/applications/{id}/files/{file_id}/view-url` (short-lived presigned GET URL) for side-by-side raw PDF/image rendering in `LLM_VISION` verification? | `FE-08` | Nice-to-have; `GET /pages/{page_number}` already powers text citations cleanly. |
| `FQ-4` | Confirm package manager (`pnpm` vs `npm`) and whether Dark Mode toggle is needed in v1 vs Editorial Daylight only (`FD-006`). | `FE-01` | **Resolved (2026-12-03):** `npm 11.7.0` + `Node v24.11.1` used (`pnpm` not installed); **Editorial Daylight** CSS tokens implemented. |

---

## Done
| Date | Task | Summary |
|---|---|---|
| 2026-12-04 | FE-08 | Implemented Findings Explorer & Slide-Over Evidence Citation Page Inspector (`F07`): added `useFindings` & `usePageEvidence` (with `staleTime: Infinity` + `p+1` prefetch) in `src/lib/queries.ts`, severity sorting/counting & injection-safe `splitHighlightedQuote` / `formatFindingValue` in `src/lib/review-utils.ts`, `<CitationChip />` (`[p.N]`, `· txn`, `[manifest]` tab routing), `<FindingCard />` (left severity border accents, `RULE`/`AI`/`SYSTEM` badges, structured values, 5+ expandable citations), `<FindingsPanel />` (clickable severity summary filters, source filters, `j`/`k` keyboard nav), `<EvidenceDrawer />` (`LLM_VISION` warning banner, `vision_confidence`, escaped `<pre>` text viewer with `<mark>` quote highlighting, `[` / `]` page stepping, `404` recovery), mounted cleanly into `<CockpitShell />`, and added 4 unit/MSW tests (17 files, 77/77 passing, `next build` clean). |
| 2026-12-04 | FE-07 | Implemented Underwriter Review Cockpit, Hero Variance & Document Manifest (`F06` core): added `recharts`, BigInt paise helpers in `src/lib/review-utils.ts`, review/metrics/manifest types & React Query hooks (`useReviewPackage`, `useApplicationMetrics`, `useApplicationManifest`), `<DeclaredVsVerifiedStrip />`, `<CashflowChart />`, `<TierCard />`, `<ManifestPanel />` (`D-007` missing required alerts, duplicate `SKIPPED` rows, `UNKNOWN` & image-only pages, `WHOLE_FILE`/extra verification, clickable `[p.start–p.end]` jumps), `<CockpitShell />` (3-pane cockpit with URL `?tab=&runId=&page=` sync, `FND_SYS_*` degradation ribbon, historic `SUPERSEDED` run banner, and `FE-08`–`FE-11` extension slots), `/applications/[id]/review`, and 9 new unit/MSW tests (16 files, 73/73 passing, `next build` clean). |
| 2026-12-03 | FE-06 | Implemented Dual-Mode Submission & Carry-Forward Studio: `upload-transfer.ts` (25 MB/50-file checks, image flag gating, S3 presigned `POST` `FormData` ordering, local multipart fallback), `useSubmissions` (4s polling) / `useOpenSubmission` / `useDeleteSubmissionFile` / `useCompleteSubmission`, `<SubmissionStudio />` (Mode A Combined + Mode B Policy Checklist + Carry-Forward + `409 ERR_UPLOAD_NOT_FOUND` highlighting), `<PipelineStepperAndSubmissions />`, and 6 new unit/MSW tests (64/64 passing, `next build` clean). |
| 2026-12-03 | FE-05 | Implemented Application Intake & Draft Editor: installed `react-hook-form` + `@hookform/resolvers`, pure string `loanApplicationInputSchema` & minimal-diff `buildApplicationPatchPayload` (`D-036`), `applyApiFormErrors`, `useCreateApplication` / `usePatchApplication`, 2-column `<ApplicationForm />` with live INR helper, PAN↔GSTIN check, sticky `<PolicyGuardrailSummary />` bounds guardrails, `/applications/new`, inline `DRAFT`-only editing on `/applications/[id]`, `/submit` starter, and 4 new unit/MSW tests (58/58 passing, zero ESLint warnings, `next build` clean). |
| 2026-12-03 | FE-04 | Implemented Applications Directory & Priority Workqueue: `formatRelativeAge`, `useApplicationsInfinite` (4s polling on `SUBMITTED`/`PROCESSING` + cursor pagination), `useApplication`, `useRetryApplication`, `<ApplicationsWorkqueue />` (`/queue` preserving `IN_REVIEW` tier-priority order + `/applications` directory + `min_tier`/`policy_profile_key` filters + `FAILED` Retry), `/applications/[id]` overview starter, and new Vitest/MSW tests (54/54 passing, `next build` clean). |
| 2026-12-03 | FE-03 | Implemented Policy Profiles Explorer: `usePolicies` & `usePolicyDetail` hooks, pure `src/lib/policy-utils.ts` (recursive `all`/`any`/metric/finding condition translator & INR/ratio parameter formatters), reusable `<PolicyGuardrailSummary />` component, `/policies` directory & `/policies/[key]` (`?version=` snapshot viewer + `404 ERR_NOT_FOUND` recovery), and 5 new Vitest/MSW tests (52/52 total passing, `next build` clean). |
| 2026-12-03 | FE-02 | Implemented encrypted `HttpOnly` `ll_session` cookie crypto, `/api/auth/{login,logout,session}`, `/api/proxy-health`, `/api/proxy/[...path]` (with path-traversal guards, `X-API-Key` injection, `DELETE` 204 pass-through, auto cookie clear on `401`/`ERR_INVALID_API_KEY`), `apiClient`, `rbac.ts`, `/login`, `AppShell`, `RoleGuard`, `HealthBadge`, `CommandPalette` (`Ctrl+K`/`Esc`), and 12 new Vitest/MSW tests (47/47 total green, production `next build` clean). |
| 2026-12-03 | FE-01 | Scaffolded Next.js 15 App Router project in `D:\financial ai frontend`, added Tailwind v4 + Precision Editorial Daylight design tokens, fonts, pure `src/lib/{types,errors,format,schemas}.ts`, accessible status/tier/severity/text-method pills, `QueryProvider`, `.env.example`, and 35 Vitest unit tests (`formatINR` up to 18 digits, `formatRatioPercent`, `ApiError`, PAN/GSTIN cross-check schemas, UI pills); `typecheck`, `lint`, `vitest`, and `next build` all pass. |
| 2026-12-03 | Docs | Authored and backend-verified complete frontend blueprint in `D:\financial ai frontend\docs/`: 13 root specification files and 10 module specs (`modules/F01..F10`), aligned against live backend code (`app/main.py`, `policies.py`, `admin.py`, `submission_service.py`, `storage.py`, `audit_service.py`, backend `PROGRESS.md`). |

---

## Exceptions to Rules
_None._
