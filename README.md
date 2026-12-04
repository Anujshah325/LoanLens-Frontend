# LoanLens Frontend

Lender-facing MSME credit underwriting workbench for **LoanLens**, built with Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, TanStack Query v5, Recharts, and Vitest/MSW. Pairs with the **LoanLens Backend API** (`D:\Financial AI`).

> **Developers & AI Agents:** Read [docs/README.md](docs/README.md), [docs/RULES.md](docs/RULES.md), and [docs/PROGRESS.md](docs/PROGRESS.md) first. The `docs/` directory is the single source of truth for frontend rules, design tokens, API contracts, and roadmap status.

---

## Prerequisites

- Node.js `>= 22 LTS` (`npm`)
- Running **LoanLens Backend API** (FastAPI on `http://127.0.0.1:8000` by default) for live integration; unit/component tests run offline with MSW mocks.

---

## Setup & Running Locally

1. **Install dependencies:**
   ```bash
   npm ci
   ```

2. **Configure environment:**
   Copy `.env.example` to `.env.local` (never commit `.env.local`) and configure server-side BFF values:
   ```bash
   cp .env.example .env.local
   ```
   - `FASTAPI_INTERNAL_URL=http://127.0.0.1:8000`
   - `SESSION_SECRET=<32+ character random secret>`

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). Browser API calls proxy through Next.js Route Handlers (`/api/auth/*`, `/api/proxy/*`) so `X-API-Key` stays inside an `HttpOnly` cookie and is never stored in browser storage (`FR-13`).

---

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
