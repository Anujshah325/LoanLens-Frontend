# CODING_STANDARDS.md — Frontend Coding Standards & Conventions

> Mandatory for all code in `D:\financial ai frontend`. Follow these rules alongside [RULES.md](RULES.md).

---

## 1. Runtime, Tooling & Packages
- **Node.js `>= 22 LTS`** + **Next.js 15 (App Router)** + **React 19** + **TypeScript 5.x (`strict: true`, `noUncheckedIndexedAccess: true`)**.
- **UI:** Tailwind CSS v4 + shadcn/ui (Radix primitives) + `lucide-react`.
- **State / Forms / Tables / Charts:** `@tanstack/react-query` v5, `@tanstack/react-table` v8, `react-hook-form`, `zod`, `recharts`, `react-markdown`, `remark-gfm`.
- **Tests:** `vitest`, `@testing-library/react`, `@testing-library/user-event`, `msw`, `@playwright/test`.
- **Lint & Format:** ESLint (`eslint-config-next`, `@typescript-eslint/strict`, no `any`) + Prettier.

---

## 2. Folder & Dependency Rules
```text
src/
  app/                 Routes, layouts, and server-only BFF route handlers (/api/auth, /api/proxy)
  components/
    ui/                Generic shadcn primitives (no domain knowledge, no API calls)
    shell/             AppShell, Sidebar, Topbar, CommandPalette
    <feature>/         applications/, submissions/, review/, policies/, audit/, admin/
  lib/
    types.ts           1:1 API_SPEC & DATA_MODEL types + enums (pure)
    format.ts          String-based INR currency, ratios, dates, checksum truncation (pure)
    schemas.ts         Zod input schemas mirroring backend validation (pure)
    errors.ts          Typed ApiError class wrapping FastAPI { error: { code, message, request_id, details } }
    api-client.ts      Browser-side client targeting /api/proxy/* (never calls FastAPI directly with raw keys)
    queries.ts         TanStack Query key factory + typed query/mutation hooks
    server/            Server-only helpers (cookie crypto, FASTAPI_INTERNAL_URL forwarding) — NEVER imported by "use client"
```

**Strict import direction:**
- `lib/types.ts`, `lib/format.ts`, `lib/schemas.ts`, `lib/errors.ts` are **pure** (no React hooks, no `fetch`, no DOM/server imports) — unit-testable in milliseconds.
- `lib/server/*` MUST import `"server-only"` so accidental client imports fail at build time.
- Components MUST NOT call `fetch(...)` directly; all server reads/writes go through `lib/queries.ts` / `lib/api-client.ts` (except direct presigned S3 upload XHR/fetch using the backend-issued presigned URL).

---

## 3. Naming Conventions
- **Files:** `kebab-case.tsx` for components/pages (`declared-vs-verified-strip.tsx`, `evidence-drawer.tsx`), `kebab-case.ts` for lib modules (`api-client.ts`).
- **Components / Types:** `PascalCase` (`ApplicationView`, `DecisionDock`).
- **Hooks:** `use<Resource><Action>` (`useReviewPackage`, `useSubmitDecision`).
- **Constants / Enums:** `UPPER_SNAKE_CASE` keys matching backend `StrEnum` string literals (`ApplicationStatus.IN_REVIEW`).
- **API DTO fields:** Keep backend `snake_case` property names in `lib/types.ts` (`requested_amount`, `risk_tier`, `declared_pan`) so zero silent field-renaming bugs occur across JSON serialization boundaries.

---

## 4. Money, Ratios, Dates & Precision (`FR-07`)
- **Rule:** Never perform JS `float` math on `Decimal` API strings (`"1500000.00"`, `"0.452000"`).
- **Formatting helper (`src/lib/format.ts`):**
  - `formatINR("1500000.00")` → `"₹15,00,000.00"` (handles negative sign `"-₹25,000.00"`, Indian `2-2-3` lakh/crore grouping purely by regex/string slicing on the integer part!).
  - `formatRatioPercent("0.612000")` → `"61.2%"` (or configurable decimal places via string decimal-point shifting, never `parseFloat(val) * 100`).
  - Missing/null numeric values → `"—"` (em-dash), never `"₹0.00"` or `"NaN"`.
- **Charts:** Only at the final Recharts `<Bar />` / `<Area />` prop boundary pass sanitized display numbers while keeping raw formatted strings in custom `<Tooltip />` renderers.
- **Dates:** Render timestamps cleanly (`03 Dec 2026, 15:45 UTC` or explicit `IST` toggle with exact timezone suffix so auditors never confuse UTC vs local day boundaries); business dates (`txn_date`) formatted `DD MMM YYYY`.

---

## 5. Error Handling & Async States
- Every TanStack Query / Mutation error resolves to `ApiError` (`code`, `message`, `requestId`, `details`).
- Form mutations MUST map `ERR_VALIDATION` (`details.fields` or `details.field`) and `ERR_TICKET_OUT_OF_RANGE` onto `react-hook-form`'s `setError(field, ...)`.
- `401 ERR_UNAUTHENTICATED` / `403 ERR_INVALID_API_KEY` automatically clears session query state and routes to `/login?next=...`.
- Non-2xx `500 ERR_INTERNAL` error cards always surface `request_id` with a 1-click copy icon.
- Never silently catch and ignore upload or mutation errors; toast or inline-banner every failure.

---

## 6. Testing Standards
- **Unit & Integration (Vitest + RTL + MSW):**
  - Pure utilities (`formatINR`, `formatRatioPercent`, PAN/GSTIN cross-field Zod schema, `ApplicationStatus` transition UI helpers) get exhaustive table-driven unit tests.
  - Every page/panel gets component tests with **MSW** mocking exact FastAPI JSON envelopes (including error envelopes like `409 ERR_STALE_ANALYSIS`, `422 ERR_COMMENTS_REQUIRED`, `422 ERR_TICKET_OUT_OF_RANGE`).
- **End-to-End (Playwright):**
  - Golden journeys tested against mocked/local API:
    1. Intake login → create app → combined upload + labelled image upload → carry-forward → complete.
    2. Underwriter queue (`Tier 4` first) → review cockpit → click finding citation `[p.14]` → verify `LLM_VISION` badge → reject without comment (`422` blocked) → submit decision with comment → verify final status + memo.
    3. Audit global chain verify → intact vs. tampered sequence alert.
  - Keyboard accessibility checks (`Tab`, `⌘K`, `Esc`) and zero console errors on E2E runs.
