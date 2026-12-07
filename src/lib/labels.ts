/**
 * Plain-language labels for backend enum values (FR-12 neutral copy).
 *
 * The API speaks in SCREAMING_SNAKE codes; people should not have to. Show these labels in the
 * UI and keep the raw code only as secondary detail (tooltips, monospace hints) where an
 * underwriter may need to cross-reference the audit trail.
 */

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrator",
  UNDERWRITER: "Underwriter",
  INTAKE: "Intake Officer",
};

const APPLICATION_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  PROCESSING: "Processing",
  IN_REVIEW: "In review",
  REFERRED_FOR_SANCTION: "Referred for sanction",
  REJECTED: "Rejected",
  FAILED: "Failed",
};

const SUBMISSION_STATUS_LABELS: Record<string, string> = {
  PENDING_UPLOAD: "Awaiting uploads",
  RECEIVED: "Received",
  PROCESSING: "Processing",
  PROCESSED: "Processed",
  FAILED: "Failed",
  SUPERSEDED: "Replaced by newer version",
};

const FILE_STATUS_LABELS: Record<string, string> = {
  PENDING_UPLOAD: "Uploading",
  UPLOADED: "Uploaded",
  VALID: "Valid",
  INVALID: "Invalid",
};

const RUN_STATUS_LABELS: Record<string, string> = {
  RUNNING: "Running",
  AWAITING_DECISION: "Awaiting decision",
  COMPLETED: "Decided",
  FAILED: "Failed",
  SUPERSEDED: "Superseded",
};

const EXTRACTION_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  EXTRACTED: "Extracted",
  PARTIAL: "Partly extracted",
  FAILED: "Could not extract",
  SKIPPED: "Not extracted",
};

const TEXT_METHOD_LABELS: Record<string, string> = {
  PDF_TEXT: "PDF text",
  LLM_VISION: "AI-transcribed image",
  MIXED: "PDF text + AI transcription",
  NONE: "No readable text",
};

const CLASSIFICATION_METHOD_LABELS: Record<string, string> = {
  RULE: "Rule match",
  LLM: "AI classified",
  DECLARED: "Label provided",
  NONE: "Not classified",
};

const FINDING_SOURCE_LABELS: Record<string, string> = {
  RULE: "Rule check",
  AI: "AI review",
  SYSTEM: "System",
};

const FINDING_CATEGORY_LABELS: Record<string, string> = {
  DECLARED_VS_PROVEN: "Declared vs verified",
  CROSS_DOCUMENT: "Cross-document",
  BANKING_BEHAVIOUR: "Banking behaviour",
  IDENTITY: "Identity",
  COMPLETENESS: "Completeness",
  POLICY_LIMIT: "Policy limit",
  QUALITATIVE: "Qualitative",
  SYSTEM: "System",
};

const SEVERITY_LABELS: Record<string, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
};

const DECISION_LABELS: Record<string, string> = {
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

/** `SOME_CODE_VALUE` → `Some code value` for codes without an explicit label. */
export function humanizeCode(code: string | null | undefined): string {
  if (!code) return "—";
  const words = code.toLowerCase().replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function pick(map: Record<string, string>, code: string | null | undefined): string {
  if (!code) return "—";
  return map[code] ?? humanizeCode(code);
}

export const roleLabel = (code: string | null | undefined) => pick(ROLE_LABELS, code);
export const applicationStatusLabel = (code: string | null | undefined) =>
  pick(APPLICATION_STATUS_LABELS, code);
export const submissionStatusLabel = (code: string | null | undefined) =>
  pick(SUBMISSION_STATUS_LABELS, code);
export const fileStatusLabel = (code: string | null | undefined) => pick(FILE_STATUS_LABELS, code);
export const runStatusLabel = (code: string | null | undefined) => pick(RUN_STATUS_LABELS, code);
export const extractionStatusLabel = (code: string | null | undefined) =>
  pick(EXTRACTION_STATUS_LABELS, code);
export const textMethodLabel = (code: string | null | undefined) => pick(TEXT_METHOD_LABELS, code);
export const classificationMethodLabel = (code: string | null | undefined) =>
  pick(CLASSIFICATION_METHOD_LABELS, code);
export const findingSourceLabel = (code: string | null | undefined) =>
  pick(FINDING_SOURCE_LABELS, code);
export const findingCategoryLabel = (code: string | null | undefined) =>
  pick(FINDING_CATEGORY_LABELS, code);
export const severityLabel = (code: string | null | undefined) => pick(SEVERITY_LABELS, code);
export const decisionLabel = (code: string | null | undefined) => pick(DECISION_LABELS, code);
