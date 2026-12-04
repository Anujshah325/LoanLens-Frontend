# F05 — Dual-Mode Submission & Carry-Forward Studio

| Status | Tasks | Code |
|---|---|---|
| DONE (`FE-06`) | `FE-06` | `src/app/(workbench)/applications/[id]/submit/page.tsx`, `src/components/submissions/submission-studio.tsx`, `src/components/applications/pipeline-stepper.tsx`, `src/lib/upload-transfer.ts` |

## 1. Purpose
Deliver a frictionless, error-proof document upload experience supporting LoanLens's **two submission modes (and mixing them in one submission)** (`D-031`), **PDF + JPEG/PNG image uploads** (`D-032`), **carry-forward versioning** (`D-013`, `D-014`), direct S3/MinIO presigned transfers, and clear failure/retry diagnostics (`M04`, `API_SPEC §2.3`).

## 2. Responsibilities
- Open or resume an open `PENDING_UPLOAD` submission (`POST /submissions`), optionally passing `carry_forward_from_submission_id`.
- Allow adding files via **Mode A (Combined Unlabelled PDF)**, **Mode B (Labelled Per-Document PDF / JPEG / PNG)**, or both in the same submission.
- Upload directly to S3/MinIO presigned POST (`upload.url`, `upload.fields`) with per-file progress bars, falling back cleanly to `POST .../files/upload` multipart when `NEXT_PUBLIC_LOCAL_UPLOAD=true`.
- Allow removing files while `PENDING_UPLOAD` (`DELETE .../files/{file_id}`).
- Complete submission (`POST .../complete` -> `202`) after verifying all staged uploads succeeded, and display the live ingestion pipeline progress.

Out of scope: page text extraction or viewing (`F07` handles `/pages/{n}`), application creation (`F04`).

## 3. UI & Component Design
- **Header & Version Switcher:** Shows `"Submission v2 (Open Draft)"` or warning banner when starting a new version on an `IN_REVIEW` / `PROCESSING` case: *"Completing this new submission will supersede the current submission and restart analysis (`D-014`)."*
- **Carry-Forward Panel (shown when prior non-empty submissions exist and no open submission yet):**
  - Lists latest prior submission (`v1 · 4 files · 38 pages`) with button `"Open v2 Carrying Forward Valid Files from v1"`.
  - Carried files appear with a subtle `Carried Forward` badge and can be unlinked (`DELETE`) if replacing a bad/wrong document.
- **Two-Panel Studio:**
  - **Left Panel — Combined Borrower Pack:** Dropzone for unlabelled PDF (`declared_doc_type: null`). Copy: *"Upload one PDF containing mixed statements, GST, ITR, and KYC. LoanLens will automatically split and verify pages."*
  - **Right Panel — Labelled Document Checklist:** Rows generated from Policy Profile `required_documents` first, plus an `"Add Additional / Optional Document"` selector for remaining `DocumentType` values (`BANK_STATEMENT`, `GST_RETURN`, `ITR`, `FINANCIAL_STATEMENT`, `BUREAU_REPORT`, `KYC`, `LOAN_STATEMENT`, `APPLICATION_FORM`, `OTHER`). Accepts `.pdf` today (`SUPPORTED_CONTENT_TYPES = {"application/pdf"}` in backend), and `.jpg`, `.jpeg`, `.png` once backend `P1-15` ships (`NEXT_PUBLIC_IMAGES_ENABLED=true`). Shows filename, size, MIME badge, upload status (`Uploading 64%`, `Uploaded`, `Failed`), and `Remove` icon.
- **Client Pre-Flight Checks (before requesting presigned URL):**
  - Reject disallowed extensions/MIME types (`application/pdf`, plus `image/jpeg` / `image/png` when `NEXT_PUBLIC_IMAGES_ENABLED=true`) immediately.
  - Check file count `<= 50` and single file size `<= max_bytes` (25 MB default).
- **Sticky Bottom Action Bar:** Shows file summary (`N files staged · K carried forward`) + `"Complete & Submit for Analysis"` button (disabled while any file upload is still in flight or `file_count === 0`).

## 4. API & State Wiring
- `POST /api/proxy/applications/${id}/submissions` → `{ carry_forward_from_submission_id }`
- Upload step per file:
  1. Request `POST /api/proxy/applications/${id}/submissions/${subId}/files/presigned-url`.
  2. Build `FormData` appending every key in `upload.fields` **before** appending `file`, and send an HTTP **`POST`** (S3 presigned POST — never `PUT`) via `XMLHttpRequest` to `upload.url` so `xhr.upload.onprogress` drives smooth progress bars!
  3. (If `NEXT_PUBLIC_LOCAL_UPLOAD=true`): `POST` multipart to `/api/proxy/applications/${id}/submissions/${subId}/files/upload`.
- `DELETE /api/proxy/applications/${id}/submissions/${subId}/files/${fileId}`.
- `POST /api/proxy/applications/${id}/submissions/${subId}/complete` → redirects to `/applications/${id}` live tracker.

## 5. Configuration
`NEXT_PUBLIC_LOCAL_UPLOAD` (`true` for dev without MinIO CORS, `false` default in prod/docker-compose); `NEXT_PUBLIC_IMAGES_ENABLED` (`false` until backend `P1-15` enables JPEG/PNG uploads, `true` thereafter).

## 6. Edge Cases
- User opens submission, starts upload, closes browser tab, and returns later → on load, check `GET /applications/{id}/submissions`: if an open `PENDING_UPLOAD` submission already exists, resume editing it automatically (`API_SPEC`: only one open submission allowed).
- `POST .../complete` returns `409 ERR_UPLOAD_NOT_FOUND` with `details.missing_file_ids: string[]` → highlight only those rows in Crimson (`Upload incomplete — re-upload or remove`) instead of clearing the whole form!
- `422 ERR_UNSUPPORTED_FILE_TYPE` (e.g., if image support disabled in backend before `P1-15`) → display exact backend message cleanly on the offending file row.
- Application is `REFERRED_FOR_SANCTION` or `REJECTED` → disable `/submit` studio (`409 ERR_APPLICATION_IMMUTABLE`).

## 7. Tests & Acceptance (`FE-06`)
- Vitest + MSW tests for: (1) Combined PDF upload flow, (2) Labelled PDF + JPEG image upload flow, (3) Carry-forward from `v1` + `DELETE` 1 file + add missing file, (4) `ERR_UPLOAD_NOT_FOUND` partial failure highlighting, (5) multipart local fallback when `NEXT_PUBLIC_LOCAL_UPLOAD=true`.
- Playwright E2E test verifies multi-file drag/select + completion triggers redirect & polling.

## 8. Dependencies
`F01`–`F04`, backend `M04` (`/submissions*`) and `M11` (`required_documents`).
