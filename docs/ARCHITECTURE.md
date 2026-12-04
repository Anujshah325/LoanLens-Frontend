# ARCHITECTURE.md — Frontend Architecture, BFF Proxy & Data Flow

> Describes the **target** LoanLens Frontend architecture (`D:\financial ai frontend`). Mirrors the rigor and layering principles of `d:\Financial AI\docs\ARCHITECTURE.md`.

---

## 1. Deployment & Network Topology

```text
                       HTTPS (Same-Origin Browser)
   Operator Browser  ◄──────────────────────────────►  Next.js 15 App Server
   (INTAKE / UW / ADMIN)     Cookie: ll_session           ├── SSR / App Router UI
         │                   (HttpOnly, encrypted)        ├── /api/auth/* (login, logout, session)
         │                                                └── /api/proxy/[...path]
         │                                                       │ injects X-API-Key
         │ Direct Presigned POST (FormData)                      ▼
         │ (PDF / JPEG / PNG up to 25MB)               FastAPI Backend (/api/v1/*)
         ▼                                                ├── /health, /ready
    S3 / MinIO Object Store ◄───────(HEAD check)──────────┤── Applications, Submissions, Reviews
                                                          └── Audit Ledger & Admin
```

| Layer | Technology | Responsibility |
|---|---|---|
| **Web & BFF** | Next.js 15 App Router, React 19, TypeScript strict | UI routing, layouts, encrypted cookie session management, `/api/proxy` forwarding |
| **Server State** | TanStack Query v5 | Query caching, cursor pagination, auto-polling on `SUBMITTED` / `PROCESSING` |
| **Client UI** | Tailwind CSS v4 + shadcn/ui + Radix UI | Institutional tokens (`DESIGN_SYSTEM.md`), accessible drawers/dialogs/command palette |
| **Tables & Charts** | TanStack Table v8 + Recharts | Filterable 500+ row bank ledger, monthly revenue/EMI visualization |
| **Forms** | React Hook Form + Zod | Strict string Decimal validation, PAN↔GSTIN cross-check, server error field binding |
| **Testing** | Vitest + RTL + MSW + Playwright | Offline mocked unit/integration tests + golden E2E browser journeys |

---

## 2. Layered Frontend Code Architecture & Dependency Direction

```text
┌────────────────────────────────────────────────────────────────┐
│ src/app/**/page.tsx        App Router pages (thin composition) │
├────────────────────────────────────────────────────────────────┤
│ src/components/<feature>/  Feature UI + cockpit components     │
├────────────────────────────────────────────────────────────────┤
│ src/lib/queries.ts         TanStack Query keys, hooks, polling │
│ src/lib/api-client.ts      Fetch wrapper + ApiError mapping    │
├──────────────────┬───────────────────────┬─────────────────────┤
│ src/components/ui│ src/lib/schemas.ts    │ src/lib/format.ts   │
│ (shadcn pure UI) │ (Zod forms, pure)     │ (INR/ratio, pure)   │
├──────────────────┴───────────────────────┴─────────────────────┤
│ src/lib/types.ts  (1:1 DTOs & enums, zero I/O)                 │
├────────────────────────────────────────────────────────────────┤
│ src/app/api/** + src/lib/server/** (Server-only BFF + crypto)  │
└────────────────────────────────────────────────────────────────┘
```

**Import rules (strictly enforced):**
1. `lib/types.ts`, `lib/format.ts`, `lib/schemas.ts`, `lib/errors.ts` are **pure** (no React, no `fetch`, no DOM/Node APIs).
2. `lib/server/*` imports `"server-only"` — client components can **never** import cookie encryption or `FASTAPI_INTERNAL_URL`.
3. `components/ui/*` stay domain-agnostic primitives.
4. Feature components read/mutate backend state strictly via `lib/queries.ts` hooks (never bare `fetch`).

---

## 3. BFF Auth & Proxy Mechanics (Why BFF instead of direct browser keys)
1. **Sign-in (`/api/auth/login`):** Receives `{ api_key }` over HTTPS POST from `/login`. BFF calls `FASTAPI_INTERNAL_URL/api/v1/auth/me` with `X-API-Key: <key>`.
   - On `200`, BFF seals `{ apiKey, reviewer }` using AES-256-GCM (`SESSION_SECRET` ≥ 32 chars) into `HttpOnly`, `SameSite=Lax`, `Secure` (in prod) cookie `ll_session`, and returns `{ reviewer }` (**without** the key).
   - On `401`/`403`, BFF forwards the exact `LoanLensError` envelope (`ERR_INVALID_API_KEY`).
2. **Proxy (`/api/proxy/[...path]`):** Handles `GET`, `POST`, `PATCH`, `DELETE`. Unseals `ll_session`, attaches `X-API-Key`, forwards query string + JSON/multipart body (`Content-Type` preserved for `.../files/upload`), and streams status/body back untouched.
3. **Why:** Keeps `ll_...` out of browser JS (`localStorage`, DevTools Storage, XSS attack surface) and eliminates FastAPI CORS header/method edge cases (`DELETE`, custom headers) in production.

---

## 4. End-to-End Frontend Sequences

### 4.1 Direct Presigned Upload vs. Local Dev Fallback (`F05`)
```text
Browser                    Next BFF Proxy              FastAPI                 MinIO / S3
  │ POST .../presigned-url ─────►│ forward X-API-Key ────►│ create file row ────►│
  │◄─────────────────────────────│◄── {file_id, upload} ──│                      │
  │ (if S3 mode) direct POST FormData to upload.url ────────────────────────────►│ stores raw PDF/img
  │ OR (if LOCAL_UPLOAD=true) POST multipart to /api/proxy/.../files/upload ────►│ API put_object
  │ POST .../complete ──────────►│ forward ──────────────►│ HEAD checks + Celery │
```

### 4.2 Interactive Citation Lookup (`F07` inside `F06`)
```text
Underwriter clicks [p.14] on Finding / Ledger Row
  │
  ▼ updates URL query (?tab=findings&page=14) & RightDock mode="evidence"
TanStack Query usePageEvidence(appId, 14)
  │ checks cache -> if miss: GET /api/proxy/applications/{id}/pages/14
  ▼
EvidenceDrawer renders:
  • Source filename + page_in_file + global p.14
  • LLM_VISION badge (if text_method === "LLM_VISION")
  • Safe escaped <pre> page_text + [Prev] / [Next] controls
```

---

## 5. Frontend Module Map (`F01`..`F10`)

| ID | Module | Directory / Location | Depends on |
|---|---|---|---|
| `F01` | Platform Core, BFF & Command Shell | `src/app/api/proxy/`, `src/components/shell/`, `src/lib/{errors,api-client,format,types}.ts` | FastAPI backend |
| `F02` | Auth Session, RBAC & Admin Reviewers | `src/app/api/auth/`, `src/app/login/`, `src/app/(workbench)/admin/` | `F01` |
| `F03` | Policy Profiles Explorer | `src/app/(workbench)/policies/`, `src/components/policies/` | `F01`, `F02` |
| `F04` | Applications Queue, Intake & Draft Editor | `src/app/(workbench)/{queue,applications}/`, `src/components/applications/` | `F01`–`F03` |
| `F05` | Dual-Mode Submission & Carry-Forward Studio | `src/app/(workbench)/applications/[id]/submit/`, `src/components/submissions/` | `F01`–`F04` |
| `F06` | Underwriter Cockpit, Metrics & Manifest | `src/app/(workbench)/applications/[id]/review/`, `src/components/review/` | `F01`–`F05` |
| `F07` | Findings Explorer & Evidence Page Inspector | `src/components/review/{findings-panel,evidence-drawer}.tsx` | `F06` |
| `F08` | Bank Transactions Ledger Explorer | `src/components/review/transaction-ledger.tsx` | `F06`, `F07` |
| `F09` | Human Decision Dock & Credit Memo Viewer | `src/components/review/{decision-dock,credit-memo-viewer}.tsx` | `F06`, `F07` |
| `F10` | Audit Timeline & Chain Verifier | `src/app/(workbench)/audit/`, `src/components/audit/` | `F01`, `F02` |
