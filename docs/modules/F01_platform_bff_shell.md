# F01 — Platform Core, BFF Proxy & Command Shell

| Status | Tasks | Code |
|---|---|---|
| DONE (`FE-01` & `FE-02`) | `FE-01`, `FE-02` | `src/lib/{types,errors,format,schemas,api-client,queries,utils}.ts`, `src/lib/server/{session,backend}.ts`, `src/app/api/proxy/[...path]/route.ts`, `src/app/api/proxy-health/route.ts`, `src/components/shell/*` |

## 1. Purpose
Provide the typed foundation, string-safe financial formatting, secure Next.js BFF API proxy, global error boundary, health indicator, and collapsible Command Shell shared across all LoanLens workbench routes.

## 2. Responsibilities
- Configure `Plus Jakarta Sans` + `JetBrains Mono` fonts and semantic CSS variables (`DESIGN_SYSTEM.md §1`).
- Implement `formatINR`, `formatRatioPercent`, `shortUuid`, and `formatUtc` without JS floating-point arithmetic (`FR-07`).
- Seal/unseal `ll_session` (`HttpOnly`, `SameSite=Lax`) cookie in `src/lib/server/session.ts`.
- Forward `/api/proxy/[...path]` requests (`GET`, `POST`, `PATCH`, `DELETE`) with `X-API-Key` to `FASTAPI_INTERNAL_URL/api/v1/[...path]`, streaming JSON/multipart requests and preserving backend error envelopes.
- Render `AppShell` (`Sidebar`, `Topbar`, `SyntheticBanner`, `HealthBadge` polling `/ready` every 30s, `⌘K` Command Palette).

Out of scope: role-specific business forms (`F04`), login page/admin CRUD (`F02`).

## 3. Component Design
- **`AppShell` (`src/components/shell/app-shell.tsx`):** Left 220px rail (collapses to 64px via toggle or `<1024px`), `52px` topbar with breadcrumbs, `⌘K` trigger, `HealthBadge`, and user menu.
- **`HealthBadge`:** Reads `/api/proxy-health` (proxying backend `/ready` + `/health`). Expects exact backend values (`app/main.py`): `"database": "connected" | "unreachable"`, `"storage": "connected" | "unreachable"`, `"checkpointer": "AsyncPostgresSaver" | "MemorySaver" | "uninitialized"`, `"status": "ready" | "not_ready"`. Shows `Emerald` (`ready` + `AsyncPostgresSaver`), `Amber` (`MemorySaver` / `uninitialized` dev notice), or `Crimson` (`503` degraded component tooltip).
- **`CommandPalette` (`⌘K` / `Ctrl+K`):** Queries `GET /api/proxy/applications?limit=20` or parses pasted UUID to jump directly to `/applications/{id}` or `/applications/{id}/review`.
- **`ApiErrorBoundary`:** Catches unexpected rendering errors or `500 ERR_INTERNAL` and shows a neutral card with copyable `request_id`.

## 4. API & Formatting Design (`src/lib/format.ts`)
- `formatINR("1500000.00")` → `"₹15,00,000.00"` (pure string split on `.`; regex groups last 3 digits, then pairs `(\d)(?=(\d\d)+$)` — handles arbitrary length integers without `Number()` overflow).
- `formatRatioPercent("0.612000", 1)` → `"61.2%"` (pure decimal-point shift by 2 characters, no float multiplication).
- `apiClient<T>(path, init)` automatically parses non-2xx `{ error: { code, message, request_id, details } }` into typed `ApiError`.

## 5. Configuration
Server env: `FASTAPI_INTERNAL_URL` (default `http://localhost:8000`), `SESSION_SECRET` (32+ bytes hex/random, fails startup outside `test` if missing). Public env: `NEXT_PUBLIC_ENV_MODE` (`dev` | `staging` | `production`), `NEXT_PUBLIC_LOCAL_UPLOAD` (`true` | `false`).

## 6. Edge Cases
- Multipart `FormData` upload through `/api/proxy/.../files/upload` MUST forward raw request body stream + original `Content-Type` boundary header untouched (never call `req.json()` on non-JSON content types).
- Backend unreachable (`ECONNREFUSED`) → BFF returns `502` JSON shaped in the standard error envelope (`ERR_BACKEND_UNREACHABLE`) so UI never sees raw HTML crash pages.
- Unreadable/corrupt cookie → treat as unauthenticated `401 ERR_UNAUTHENTICATED` and clear cookie cleanly.

## 7. Tests & Acceptance (`FE-01`, `FE-02`)
- Unit tests (`vitest`): `formatINR` on `"0"`, `"-25000.50"`, `"500000.00"`, `"1500000.00"`, `"9999999999999999.99"`, `null`; `formatRatioPercent` on `"0.000000"`, `"0.165000"`, `"1.250000"`.
- BFF Route tests: verify cookie sealing/unsealing, `X-API-Key` never echoed back in response headers/JSON, multipart header pass-through, and error envelope preservation.

## 8. Dependencies
Backend `M01` (`/health`, `/ready`, error envelope).
