# F10 — Audit Timeline & Cryptographic Hash-Chain Verifier

| Status | Tasks | Code |
|---|---|---|
| DONE (`2026-12-04`) | `FE-11` | `src/app/(workbench)/audit/page.tsx`, `src/components/audit/{audit-timeline,chain-verifier-card,application-audit-panel,global-audit-console}.tsx`, `src/lib/queries.ts` |

## 1. Purpose
Surface LoanLens's tamper-evident, append-only **SHA-256 Audit Ledger** (`M14`, `API_SPEC §2.6`) both per-application inside the Review Cockpit (`Audit` tab) and system-wide at `/audit` so underwriters, compliance teams, and admins can inspect chronological events and cryptographically verify ledger integrity on demand (`R-14`, `SC-10`).

## 2. Responsibilities
- Display chronological `audit_events` for an application (`GET /api/v1/applications/{id}/audit` or `/audit/verify`).
- Trigger and visualize per-application and global hash-chain verification (`GET /api/v1/audit/verify?from_seq=&to_seq=`).
- Highlight exact sequence & failure kind (`HASH_MISMATCH`, `PREV_LINK_MISMATCH`, `PAYLOAD_HASH_MISMATCH`, `SEQ_GAP`) whenever `chain_intact === false`.

Out of scope: editing, deleting, or hiding audit rows (impossible by design `R-19`).

## 3. UI & Component Design
- **Verification Banner (`chain-verifier-card.tsx`):**
  - Idle / Ready state: `"Verify Hash Chain"` button (with optional `from_seq` / `to_seq` range inputs on global `/audit` page).
  - Verified Intact (`chain_intact: true`): Emerald shield card — `"Cryptographic Chain Intact — Verified {events_checked} consecutive events (SHA-256 payload & prev_hash links valid)."`
  - Tamper / Break Detected (`chain_intact: false`): High-contrast Crimson alert card — `"Chain Integrity Alert — First broken sequence: #{first_broken_seq}"` + table listing every `{ seq, problem }` (`HASH_MISMATCH`, `PREV_LINK_MISMATCH`, `PAYLOAD_HASH_MISMATCH`, `SEQ_GAP`).
- **Audit Event Timeline (`audit-timeline.tsx`):**
  - Chronological vertical timeline (`seq` ascending), showing:
    - Sequence `#seq` monospace pill + `event_type` badge (`APPLICATION_CREATED`, `APPLICATION_UPDATED`, `SUBMISSION_RECEIVED`, `SUBMISSION_SUPERSEDED`, `ANALYSIS_COMPLETED`, `DECISION_RECORDED`, etc.)
    - Actor (`REVIEWER:{uuid_short}` or `SYSTEM:{component}`) + `occurred_at` UTC timestamp
    - `self_hash[:12]` & `prev_hash[:12]` copyable cryptographic link pills
    - Expandable **Event Payload JSON** viewer (pretty-printed canonical fields, e.g., `set_checksum`, `comments_hash`, `memo_hash`, `declared` snapshot).

## 4. API & State Wiring
- `useApplicationAuditVerify(appId, enabled)`: `GET /api/proxy/applications/${appId}/audit/verify` (or `/audit` for non-verify load).
- `useGlobalAuditVerify(fromSeq?, toSeq?)`: manual mutation/refetch trigger (`enabled: false` until operator clicks Verify or auto-runs once on `/audit`, respecting backend `10/minute` verify rate limit!).

## 5. Configuration
Respects backend `10/minute` rate limit on `/audit/verify` — show clear cooldown toast on `429 ERR_RATE_LIMITED` and disable button cleanly during request.

## 6. Edge Cases
- Application with `0` events (unexpected/legacy fallback) → clear empty message.
- `from_seq > to_seq` validation caught client-side before sending.
- Rate-limited verify click (`429`) keeps previously fetched verification result visible rather than wiping screen.

## 7. Tests & Acceptance (`FE-11`)
- Vitest + MSW tests confirm: intact chain renders Emerald card with exact `events_checked`, broken chain with `first_broken_seq: 42` and `PAYLOAD_HASH_MISMATCH` renders Crimson alert table, and `INTAKE` users cannot open `/audit` (`403` guarded).

## 8. Dependencies
`F01`, `F02`, `F06`, backend `M14` (`/audit/verify`, `/applications/{id}/audit*`).
