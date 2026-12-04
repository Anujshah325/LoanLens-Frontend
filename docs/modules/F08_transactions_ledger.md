# F08 — Bank Transactions Ledger Explorer

| Status | Tasks | Code |
|---|---|---|
| DONE (`2026-12-04`) | `FE-09` | `src/components/review/{transaction-ledger,transaction-filters}.tsx`, `src/lib/{types,queries,review-utils}.ts` |

## 1. Purpose
Enable underwriters to audit the extracted, classified bank transaction ledger (`GET /api/v1/applications/{id}/transactions`) with fast multi-facet filtering (`category`, `direction`, date range), instant running-balance verification alerts (`balance_check_ok`), `rule_tags` inspection, and 1-click `[p.{page_number}]` jumps into the Evidence Drawer (`M06`, `M07`, `D-047`..`D-049`).

## 2. Responsibilities
- Render server-paginated/cursor-fetched transactions in a dense, readable TanStack Table v8 grid.
- Support filtering by `TxnCategory` (grouped into Credits, Debits, and `UNCLASSIFIED`), `TxnDirection` (`CREDIT`/`DEBIT`), and date `from`..`to`.
- Surface `balance_check_ok === false` rows with a clear neutral warning icon (`"Running balance check failed on this row"`) so underwriters verify possible OCR/vision digit errors (`D-032`).
- Link every row's `p.{page_number}` straight into `F07` Evidence Drawer.

Out of scope: manually recategorizing transactions in the UI (categories come deterministically/AI-classified from the `analysis_run`; post-MVP override would require re-running M08–M12).

## 3. UI & Component Design
- **Filter Strip & Quick Presets:**
  - Quick Preset Chips (1 click): `All`, `Unclassified Only` (`category=UNCLASSIFIED`), `Owner Capital / Self Transfers`, `EMI Repayments` (`category=EMI_REPAYMENT`), `Bounces` (`category=BOUNCE_RETURN`).
  - Dropdowns: Category (`TxnCategory` grouped), Direction (`All` | `CREDIT` | `DEBIT`), Date Range (`from`, `to`).
- **Ledger Columns (fixed widths + crisp `tabular-nums` alignment):**
  1. `Date` (`txn_date`, `DD MMM YY`)
  2. `Narration` (truncated with full multi-line expand/tooltip; `rule_tags` pills like `BOUNCE_CHARGE`, `NACH_ECS`, `UPI`, `SELF_HINT` subtly displayed underneath)
  3. `Category` badge + `method` subtle indicator (`RULE` vs `LLM`) + `confidence` on hover
  4. `Debit (₹)` (right-aligned `JetBrains Mono`)
  5. `Credit (₹)` (right-aligned `JetBrains Mono`, Emerald tint for `OPERATING_REVENUE`)
  6. `Balance (₹)` + `balance_check_ok` status icon (`Check` muted on true, `AlertTriangle` Amber on false, `"—"` on null)
  7. `Ref` (`p.{page_number}` clickable button opening Evidence Drawer)

## 4. API & State Wiring
- `useTransactions(appId, { analysisRunId, category, direction, from, to, cursor })`: `GET /api/proxy/applications/${appId}/transactions`.
- Deep-link support: clicking a transaction citation inside a Finding (`F07`) can optionally open the `Ledger` tab filtered/scrolled or inspect its page directly.

## 5. Configuration
None. Read-only for `UNDERWRITER` and `ADMIN`.

## 6. Edge Cases
- Empty transactions list (e.g., `BANK_STATEMENT` missing or extraction `FAILED`) → clear empty state pointing to the Manifest tab (`F06`) rather than a generic `"No data"` message.
- Narrations containing HTML/special characters → escaped safely (`FR-14`).
- Balance check `null` (first row of statement has no previous balance) → show neutral `"Opening / N/A"` indicator, NOT failed!

## 7. Tests & Acceptance (`FE-09`)
- Vitest + MSW tests verify: category/direction/date query params sent properly, `Debit` vs `Credit` placement by `direction`, `balance_check_ok === false` renders warning pill while `null` does not, clicking `p.{n}` triggers Evidence Drawer callback.

## 8. Dependencies
`F06`, `F07`, backend `M06`, `M07`, `M13` (`/transactions`).
