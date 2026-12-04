# F07 — Findings Explorer & Evidence Citation Page Inspector

| Status | Tasks | Code |
|---|---|---|
| DONE (`2026-12-04`; `FE-08` & `FE-13`) | `FE-08`, `FE-13` | `src/components/review/{findings-panel,finding-card,evidence-drawer,citation-chip,ai-review-panel}.tsx`, `src/lib/queries.ts`, `src/lib/review-utils.ts` |

## 1. Purpose
Provide fast, neutral, evidence-first inspection of every deterministic (`RULE`), qualitative (`AI`), and degradation (`SYSTEM`) finding (`M09`, `M10`), linked instantaneously to a **Slide-over / Right-Docked Evidence Page Inspector** showing the exact source page text and `LLM_VISION` provenance (`R-10`, `R-12`, `D-032`).

## 2. Responsibilities
- Render `findings` ordered `CRITICAL` → `HIGH` → `MEDIUM` → `LOW` with severity counts summary pills (`CRITICAL: 1 · HIGH: 3 · MEDIUM: 2 · LOW: 1`).
- Filter findings client/server-side (`?severity=&source=`) across `RULE`, `AI`, `SYSTEM` (`GET /applications/{id}/findings`).
- Render neutral title, description, structured `values` pills (e.g., `declared: ₹5,00,000.00`, `observed: ₹3,12,450.00`, `difference_pct: -37.5%`), and **clickable citation chips**.
- Open **Evidence Citation Drawer** (`GET /applications/{id}/pages/{page_number}`) inside the Right Dock when any page chip is clicked, supporting `[` / `]` next-previous page stepping and `j` / `k` finding selection.

Out of scope: modifying or dismissing findings (findings are immutable outputs of an `analysis_run`).

## 3. UI & Component Design
- **Severity & Source Treatment (WCAG AA — icon + label + border):**
  - `CRITICAL` (`#DC2626` crimson left accent border + `OctagonAlert` icon)
  - `HIGH` (`#D97706` amber left accent border + `TriangleAlert` icon)
  - `MEDIUM` (`#0284C7` sky border + `Info` icon)
  - `LOW` (`#64748B` slate border + `CircleDot` icon)
  - Source pill: `RULE` (Deterministic Code), `AI` (Qualitative Review), `SYSTEM` (`#7C2D12` dark-amber warning badge for `FND_SYS_*` degraded states!).
- **Citation Chips (`<CitationChip />`):**
  - If `citation.page_number != null`: Cobalt pill `[p.14]` (plus optional `· txn` icon if `transaction_id` present). Clicking sets `?page=14` and activates Right Dock `Page Viewer` tab!
  - If `citation.page_number == null` and `citation.field` exists (e.g., `field: "manifest"`, `field: "submission_files"` for missing/invalid docs per `D-052`): Slate pill `[manifest]` jumping cleanly to the `Manifest` tab instead of a dead page call!
- **Evidence Citation Drawer (`evidence-drawer.tsx`):**
  - Top meta bar: `"Page 14"` (`<` `[` Prev | `]` Next `>`), `source_filename` (`hdfc_apr_sep.pdf`), `page_in_file` (`p. 4 in file`), `detected_type` pill (`BANK_STATEMENT · 96%`).
  - **Vision Provenance Callout (`D-032`):** Whenever `text_method === "LLM_VISION"`, render a prominent amber banner:
    `LLM Vision Transcription — Text transcribed verbatim from image/scan. Verify extracted amounts against running balance checks.`
    (and show `vision_confidence` when present).
  - **Safe Text Viewer (`FR-14`):** Escape HTML; render `page_text` inside a crisp `#F1F5F9` `<pre className="font-mono text-xs whitespace-pre-wrap">` viewer (preserving tabular column alignment!). If `citation.quote` is present (`AI` qualitative finding excerpt), highlight matching text safely using React string splitting (no `dangerouslySetInnerHTML`).
  - **Optional Raw Image/PDF Tab (`FQ-3`):** When backend provides presigned view URL, toggle `"Text Layer"` | `"Original Scan"`.

## 4. API & State Wiring
- `useFindings(appId, { analysisRunId, severity, source })` (hydrated initially from `/review` for unfiltered view; queries `/findings` when filtered).
- `usePageEvidence(appId, pageNumber, enabled)`: `GET /api/proxy/applications/${appId}/pages/${pageNumber}` (`staleTime: Infinity` because submission pages for a submission are immutable!).
- Prefetch next page (`pageNumber + 1`) softly when drawer opens for instant `[` / `]` browsing.

## 5. Configuration
None.

## 6. Edge Cases
- Finding has 20+ transaction citations (`FND_BANK_HIGH_NON_OPERATING_CREDITS`) → show first 5 chips inline + `+15 more` expandable pill so cards stay compact and scannable!
- Page number requested returns `404 ERR_NOT_FOUND` → show clean drawer state `"Page not found in this submission"` with close button.
- Extraction issue finding (`FND_DOC_EXTRACTION_PARTIAL`) pointing to multiple pages → each page chip steps cleanly across those pages.

## 7. Tests & Acceptance (`FE-08`)
- MSW + RTL tests confirm:
  - Clicking `[p.14]` opens Evidence Drawer and displays `LLM_VISION` badge when `text_method === "LLM_VISION"`.
  - `[manifest]` field citation switches to Manifest tab cleanly without calling `/pages/null`.
  - Adversarial script tag `<script>alert(1)</script>` inside `page_text` renders strictly as literal plain text (no DOM injection).
  - Keyboard `j`/`k` navigates finding highlight and `]`/`[` navigates pages.

## 8. Dependencies
`F06`, backend `M05`, `M09`, `M10`, `M13` (`/findings`, `/pages/{page_number}`).
