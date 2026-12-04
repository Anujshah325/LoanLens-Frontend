# DESIGN_SYSTEM.md — UI/UX Design Tokens, Layouts & Component Patterns

> Built to make LoanLens look and feel like an **institutional-grade MSME Credit Underwriting Workbench** — calm, dense where helpful, crisp contrast, zero fluff, keyboard-fast.

---

## 1. Visual Aesthetic: "Precision Editorial Daylight"

| Semantic Token | CSS Variable | Hex / Value | Where Used |
|---|---|---|---|
| Canvas | `--bg-canvas` | `#F8FAFC` | Main viewport background |
| Elevated Surface | `--bg-surface` | `#FFFFFF` | Cards, table surfaces, drawers, dialogs |
| Muted Well | `--bg-muted` | `#F1F5F9` | Table headers, `<pre>` page text container, secondary tabs |
| Hairline Border | `--border-subtle` | `#E2E8F0` | 1px card/pane borders (prefer borders over drop shadows) |
| Strong Border | `--border-strong` | `#CBD5E1` | Focused inputs, table dividers |
| Primary Ink | `--text-primary` | `#0F172A` | Headings, INR KPI values, table cells |
| Secondary Ink | `--text-secondary` | `#475569` | Form labels, column headers, timestamps |
| Muted Ink | `--text-muted` | `#64748B` | Captions, UUID shorts, empty states |
| Brand Cobalt | `--accent-primary` | `#1D4ED8` (`#EFF6FF` tint) | Active nav, primary CTA, `[p.14]` citation links, focus ring |
| Tier 1 / Verified / Approved | `--tone-emerald` | `#059669` (`#ECFDF5` bg) | Tier 1, Chain Intact, `REFERRED_FOR_SANCTION` |
| Tier 2 / Processing | `--tone-sky` | `#0284C7` (`#F0F9FF` bg) | Tier 2, `PROCESSING`, `SUBMITTED` |
| Tier 3 / Caution / Vision | `--tone-amber` | `#D97706` (`#FFFBEB` bg) | Tier 3, `HIGH` severity, `LLM_VISION` pill, `PARTIAL` extraction |
| Tier 4 / Critical / Rejected | `--tone-crimson` | `#DC2626` (`#FEF2F2` bg) | Tier 4, `CRITICAL` severity, `FAILED`, `REJECTED`, broken audit chain |

---

## 2. Typography & Number Display

- **Primary UI Font:** `Plus Jakarta Sans` (weights 400, 500, 600, 700) — geometric clarity without consumer playfulness.
- **Numeric & Reference Font:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` on **every**:
  - INR Rupee amount (`₹15,00,000.00`, right-aligned in tables)
  - Ratio / FOIR / DSCR (`0.612000` / `61.2%`)
  - Citation chips (`p.14`, `txn 8a4f...`), SHA-256 checksums (`64d8f1a2...`), `external_ref` (`LOS-2026-000123`)
  - Dates (`03 Dec 2026 15:45 UTC`) and `page_text` monospace reader blocks.

---

## 3. Key Screen Wireframes & Spatial Architecture

### 3.1 Global Workbench Shell (`1280px+` desktop target; responsive collapse `<1024px`)
- **Synthetic Banner (`28px` height):** Subtle top strip in `#FFFBEB` / `#92400E` when not hardened production: `"Synthetic Evaluation Mode — Use synthetic M16 documents only. No real borrower PII."`
- **Top Header (`52px`):** Breadcrumb path | Global `⌘K` Quick Jump (`LOS-ref`, `business_name`, `application UUID`) | API Status Dot (`GET /ready`: Emerald = Ready, Amber = Checkpointer Memory, Crimson = Storage/DB Down) | Active Reviewer Pill (`Asha K. · UNDERWRITER`) + Sign Out.
- **Left Navigation Rail (`220px`, collapsible to `64px`):**
  - Role-filtered items (`ADMIN` / `UNDERWRITER` / `INTAKE` exact capability separation).

### 3.2 Applications Priority Queue (`/queue` & `/applications`)
- **Top Tabs with Live Counts:** `Needs Review (IN_REVIEW)` (default for Underwriter), `Processing`, `Drafts`, `Decided`, `Failed`, `All`.
- **Priority Lock Indicator:** On `Needs Review`, display a crisp pill: `Sorted by Risk Tier ↓ then Oldest ↑` (matching backend `IN_REVIEW` sort, never re-sorted arbitrarily on the client).
- **Filter Toolbar:** Search external ref, Policy Profile filter, `Min Tier` filter (`All`, `Tier 2+`, `Tier 3+`, `Tier 4`), cursor "Load More".

### 3.3 Dual-Mode Submission Studio (`/applications/[id]/submit`)
- **Mode Clarity without Restriction (`D-031`):** Side-by-side or toggleable cards **within the same submission**:
  - **Left Card — Combined Unlabelled PDF:** Single dropzone (`application/pdf`), shows `"LoanLens auto-splits & detects all document types"`.
  - **Right Card — Labelled Individual Files:** Guided checklist rows for profile `required_documents` + optional types (`BANK_STATEMENT`, `GST_RETURN`, `ITR`, `FINANCIAL_STATEMENT`, `BUREAU_REPORT`, `KYC`, `LOAN_STATEMENT`, `APPLICATION_FORM`, `OTHER`), accepting `.pdf`, `.jpg`, `.jpeg`, `.png` (image MIME toggle tied to backend capability).
- **Carry Forward Strip (`v2+`):** One-click `"Carry forward files from v{n}"` showing inherited files with `Carried from v1` tag and optional `Unlink` (`DELETE`) before submitting.
- **Sticky Submission Summary Bar:** `Total files: N (K carried forward) · Estimated ready` + primary `"Complete & Start Analysis"` CTA.

### 3.4 3-Pane Underwriter Review Cockpit (`/applications/[id]/review`)
```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ ← Queue | Shree Ganesh Traders · LOS-2026-000123 | [Tier 3] [IN_REVIEW]                │
│ Sub v2 (64d8f1a2) · working_capital_small v1.0.0 · anthropic/claude-sonnet-5-5         │
├──────────────┬───────────────────────────────────────────────┬─────────────────────────┤
│ LEFT RAIL    │ CENTER STAGE                                  │ RIGHT STICKY DOCK       │
│ (220px)      │                                               │ (390px, resizable)      │
│              │ ┌── Declared vs. Verified Hero Strip ───────┐ │ [Decision] [Page Viewer]│
│ • Overview   │ │ Rev: ₹5,00,000 vs ₹3,12,450 (-37.5% ▼)    │ │                         │
│ • Findings   │ │ EMI: ₹25,000 vs ₹85,000 (+₹60,000 ▲)      │ │ Tier 3 Reason List      │
│ • Ledger     │ │ FOIR: 61.2% vs Max 50.0% [BREACH]         │ │ • DECLARED_REV_MISMATCH │
│ • Manifest   │ │ Bounces: 2 · Vision Pages: 4              │ │ • FOIR_EXCEEDED         │
│ • Memo       │ └───────────────────────────────────────────┘ │                         │
│ • Audit      │                                               │ ── Record Decision ───  │
│              │ [Overview] [Findings (7)] [Ledger (214)] ...  │ ( ) Approve -> Sanction │
│ Run Selector │                                               │ ( ) Reject              │
│ ▾ Run #2     │ Finding Cards (CRITICAL -> LOW) with          │ Comments* (required ≥T3)│
│   (Current)  │ neutral summary + [p.14] [txn 4f9a] chips     │ [_____________________] │
│   Run #1     │                                               │ [Submit Decision]       │
└──────────────┴───────────────────────────────────────────────┴─────────────────────────┘
```
- **When `[p.14]` is clicked:** Right Dock smoothly switches to the **Page Viewer** tab, keeping the Center Stage in place! Switching back to **Decision** never loses unsaved comment drafts.
- **Responsive `< 1280px`:** Right Dock transforms into a Radix `Sheet` slide-over drawer while keeping Decision accessible via a sticky bottom action bar.

---

## 4. Accessibility & Keyboard Ergonomics
- `⌘K` / `Ctrl+K` — Open Global Command Search
- `j` / `k` — Highlight next / previous Finding in Cockpit
- `Enter` — Open first page citation of highlighted Finding
- `[` / `]` — Previous / Next page inside Evidence Drawer
- `Esc` — Close modal / command palette / drawer sheet
- Zero color-only indicators: every severity (`CRITICAL`..`LOW`), tier (`T1`..`T4`), and status uses **text label + distinct icon + subtle background**.
