# F02 — Auth Session, RBAC & Admin Reviewer Management

| Status | Tasks | Code |
|---|---|---|
| DONE (`FE-02` & `FE-12`) | `FE-02`, `FE-12` | `src/app/login/page.tsx`, `src/app/api/auth/{login,logout,session}/route.ts`, `src/lib/rbac.ts`, `src/components/shell/role-guard.tsx`, `src/app/(workbench)/admin/reviewers/page.tsx`, `src/components/admin/{admin-reviewers-panel,create-reviewer-dialog,deactivate-reviewer-dialog,one-time-key-modal}.tsx` |

## 1. Purpose
Authenticate lender operators with their `X-API-Key` (`ll_...`) via secure BFF session routes, enforce role-aware navigation & route protection (`ADMIN`, `UNDERWRITER`, `INTAKE`), and give `ADMIN` users reviewer provisioning, key rotation, and deactivation controls (`API_SPEC §2.8`).

## 2. Responsibilities
- API key sign-in & sign-out flow (`/login`).
- Expose current `ReviewerView` session context (`useSession()`) without ever exposing the raw `api_key`.
- Role guards: redirect or render clean `403` state when a route is restricted for the current role.
- Admin table `/admin/reviewers` (`POST /admin/reviewers`, `GET`, `rotate-key`, `deactivate`) with one-time key reveal security modal (`FD-013`).

Out of scope: borrower login (non-goal `D-002`), password reset (auth is `X-API-Key`, `M02`).

## 3. UI & Component Design
- **Sign-In Card (`/login`):** Password-masked API key input (`type="password"` with brief visibility eye toggle), optional `Dev Quick-Hint` note explaining keys begin with `ll_`, inline `ERR_INVALID_API_KEY` error display, redirects to `next` param or role default (`/queue` for `UNDERWRITER`, `/applications` for `INTAKE`/`ADMIN`).
- **Role Navigation Matrix (`Sidebar`):**
  - `UNDERWRITER`: `Priority Queue (/queue)`, `Applications (/applications)`, `Policies (/policies)`, `Audit Chain (/audit)`.
  - `INTAKE`: `My Applications (/applications)`, `New Application (/applications/new)`, `Policies (/policies)`.
  - `ADMIN`: `Applications (/applications)`, `New Application (/applications/new)`, `Review Queue (/queue)`, `Policies (/policies)`, `Audit Chain (/audit)`, `Team & Keys (/admin/reviewers)`.
- **Admin Reviewers Page (`/admin/reviewers`):**
  - Table columns: `display_name`, `email`, `role` badge, `is_active` badge (`Active` / `Deactivated`), `last_used_at` (relative + UTC tooltip), `created_at`, Actions (`Rotate Key`, `Deactivate`).
  - **Create / Rotate Modal (`OneTimeKeyModal`):** Immediately displays returned `api_key` (`ll_...`) in monospace copy box with **Copy Key** button + required checkbox `"I have copied and stored this key securely — it cannot be retrieved again"` before enabling **Done**; `useEffect` cleanup zeroes key state.
  - **Deactivate Confirmation Dialog:** Explains key invalidation is immediate and `ADMIN` cannot deactivate the last remaining active admin (`M02`).

## 4. API & State Wiring
- `POST /api/auth/login` → calls backend `GET /api/v1/auth/me` (*gap `FQ-1`*).
- `GET /api/auth/session` → unseals cookie locally (plus periodic background re-check), returns `{ authenticated, reviewer }`.
- `POST /api/auth/logout` → clears `ll_session`, resets TanStack Query cache (`queryClient.clear()`).
- Queries: `['admin', 'reviewers', cursor]`; mutations invalidate `['admin', 'reviewers']`.

## 5. Configuration
`ADMIN` UI hidden unless `session.reviewer.role === "ADMIN"`.

## 6. Edge Cases
- Last active `ADMIN` deactivation attempt returns `409 ERR_INVALID_STATE` → show backend message in dialog without closing unexpectedly.
- Reviewer key rotated or deactivated while signed in on another browser tab → next `/api/proxy/*` call gets `403 ERR_INVALID_API_KEY` → auto-clears session cookie and navigates to `/login?reason=session_expired`.
- Cursor pagination on `/admin/reviewers` follows backend `ts|uuid` `next_cursor`.

## 7. Tests & Acceptance (`FE-02`, `FE-12`)
- Role guard tests verify `INTAKE` visiting `/admin/reviewers` or `/audit` sees `Access Restricted`, never fires admin API calls.
- MSW test for creating a reviewer & rotating a key confirms `api_key` renders once, copy button works, and closing modal clears the plaintext key from DOM.

## 8. Dependencies
`F01`, backend `M02` (`/admin/reviewers/*` + `FQ-1` `/auth/me`).
