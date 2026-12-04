# LoanLens Frontend — Documentation Index (START HERE)

> **To any AI agent or developer picking up this project:** this `docs/` folder is the single source of truth for the LoanLens web workbench (`D:\financial ai frontend`). Read the core files below **in order** before writing any code. It pairs with the LoanLens backend specs (`d:\Financial AI\docs\`). If the UI plan and the backend `API_SPEC.md` / `DATA_MODEL.md` disagree, **stop and report it to the user** (rule `FR-03`).

---

## What the LoanLens Frontend Is (one paragraph)
The **LoanLens Frontend** is the lender-facing MSME credit underwriting workbench for Indian NBFCs, small finance banks, and fintech lenders. Intake teams (`INTAKE` / `ADMIN`) create loan applications with borrower-declared figures against a selected configurable policy profile and upload document packs either as **one combined unlabelled PDF**, **labelled per-document files (PDF, JPEG, PNG)**, or a mix — with **carry-forward versioning** so missing documents can be added without re-uploading everything. Underwriters (`UNDERWRITER` / `ADMIN`) work a risk-tier-prioritized review queue (`risk_tier DESC, created_at ASC`), audit **Declared vs. Verified** KPI comparisons, filter classified bank transactions, click any finding citation straight to the exact transcribed **page text** (clearly distinguishing `PDF_TEXT` from `LLM_VISION` verbatim transcriptions), inspect the deterministic credit memo, verify the tamper-evident **SHA-256 audit chain**, and record every final human decision (`APPROVED` → `REFERRED_FOR_SANCTION`, or `REJECTED`). Borrowers **never** access this application (`D-002`).

---

## Reading Order

| # | File | What it gives you | Must read? |
|---|---|---|---|
| 1 | [RULES.md](RULES.md) | Mandatory rules: JS `Decimal`-string safety, citations, neutral human gate, security, git | **Yes, always** |
| 2 | [PROGRESS.md](PROGRESS.md) | Current status, verified baseline, open backend alignment questions, exact `NEXT` task | **Yes, always** |
| 3 | [VISION.md](VISION.md) | Personas, UI principles, UX success criteria (`FSC-1`..`FSC-8`), non-goals | Yes (first session) |
| 4 | [END_TO_END_FLOW.md](END_TO_END_FLOW.md) | Step-by-step user journey across screens, live status transitions, UI badge matrix | Yes (first session) |
| 5 | [ARCHITECTURE.md](ARCHITECTURE.md) | Next.js App Router + BFF proxy, layer rules, folder map, TanStack Query polling | Yes (first session) |
| 6 | [CODING_STANDARDS.md](CODING_STANDARDS.md) | TypeScript strictness, formatting/lint rules, money/ratio string discipline, test patterns | Yes, before coding |
| 7 | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Institutional light theme tokens, typography, 3-pane cockpit wireframes, accessibility | Yes, before UI work |
| 8 | [TYPE_MODELS.md](TYPE_MODELS.md) | 1:1 TypeScript interfaces, enums, Zod form schemas, UI state guards | When handling data |
| 9 | [API_CONTRACT.md](API_CONTRACT.md) | Screen-to-endpoint contract, error envelope mapping, CORS/auth backend prerequisites | When calling APIs |
| 10 | [modules/](modules/) | Detailed implementation spec per frontend module (`F01`–`F10`) | The module(s) your task touches |
| 11 | [DECISIONS.md](DECISIONS.md) | Every frontend product & technical decision (`FD-001`..`FD-015`) and rationale | When unsure "why" |
| 12 | [GLOSSARY.md](GLOSSARY.md) | Finance & UI terminology (`FOIR`, `DSCR`, `LLM_VISION`, Carry Forward, Tier 1–4) | When a term is unclear |
| 13 | [ROADMAP.md](ROADMAP.md) | Phased tasks `FE-01`..`FE-12` with exact acceptance criteria | **Yes, always** |

---

## Module Index

| ID | Module | Spec | Tasks |
|---|---|---|---|
| F01 | Platform Core, BFF Proxy & Command Shell | [modules/F01_platform_bff_shell.md](modules/F01_platform_bff_shell.md) | `FE-01`, `FE-02` |
| F02 | Auth Session, RBAC & Admin Reviewer Management | [modules/F02_auth_session_rbac.md](modules/F02_auth_session_rbac.md) | `FE-02`, `FE-12` |
| F03 | Policy Profiles Explorer | [modules/F03_policies_explorer.md](modules/F03_policies_explorer.md) | `FE-03` |
| F04 | Applications Queue, Intake & Draft Editor | [modules/F04_applications_queue_intake.md](modules/F04_applications_queue_intake.md) | `FE-04`, `FE-05` |
| F05 | Dual-Mode Submission & Carry-Forward Studio | [modules/F05_submission_studio.md](modules/F05_submission_studio.md) | `FE-06` |
| F06 | Underwriter Cockpit, Metrics & Document Manifest | [modules/F06_review_cockpit_metrics.md](modules/F06_review_cockpit_metrics.md) | `FE-07` |
| F07 | Findings Explorer & Evidence Page Inspector | [modules/F07_findings_and_citations.md](modules/F07_findings_and_citations.md) | `FE-08` |
| F08 | Bank Transactions Ledger Explorer | [modules/F08_transactions_ledger.md](modules/F08_transactions_ledger.md) | `FE-09` |
| F09 | Human Decision Dock & Credit Memo Viewer | [modules/F09_decision_and_credit_memo.md](modules/F09_decision_and_credit_memo.md) | `FE-10` |
| F10 | Audit Timeline & Cryptographic Chain Verifier | [modules/F10_audit_and_verification.md](modules/F10_audit_and_verification.md) | `FE-11` |

---

## Kickoff Prompt (for starting any frontend agent session)
```text
You are joining the LoanLens Frontend project (D:\financial ai frontend). The folder docs/ is the single source of truth.
1. Read docs/README.md, docs/RULES.md, and docs/PROGRESS.md, then (first session) docs/VISION.md,
   docs/END_TO_END_FLOW.md, docs/ARCHITECTURE.md, docs/CODING_STANDARDS.md, docs/DESIGN_SYSTEM.md, and docs/API_CONTRACT.md.
2. Follow docs/RULES.md strictly: never use JS floats for financial math; never pre-select Approve/Reject;
   never store X-API-Key in localStorage; never commit or push.
3. Run typecheck, lint, and tests and confirm the baseline matches docs/PROGRESS.md.
4. Pick up the task marked NEXT in docs/PROGRESS.md. Read its entry in docs/ROADMAP.md and its spec(s)
   in docs/modules/. State your short plan, then implement and test it.
5. Before stopping, update docs/PROGRESS.md (and docs/modules/ status) so the next agent can continue seamlessly.
```

---

## Document Conventions
- Status tags: `NOT STARTED`, `IN PROGRESS`, `DONE`, `BLOCKED (waiting on backend)`.
- Stable IDs: frontend rules `FR-xx`, decisions `FD-xxx`, tasks `FE-xx`, success criteria `FSC-xx`, modules `Fxx`, backend finding codes `FND_*`.
- "MUST / MUST NOT / SHOULD / MAY" follow RFC 2119.
