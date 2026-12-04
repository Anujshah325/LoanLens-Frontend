# TYPE_MODELS.md — TypeScript Enums, Domain Interfaces & Zod Schemas

> Mirrors `d:\Financial AI\docs\DATA_MODEL.md` and `d:\Financial AI\app\domain\models.py` 1:1. Lives in `src/lib/types.ts` and `src/lib/schemas.ts`. Property names stay `snake_case` (`FD-004`). Monetary & ratio types are `string` (`FR-07`).

---

## 1. Enums (`src/lib/types.ts`)

```ts
export const ReviewerRole = {
  ADMIN: "ADMIN",
  UNDERWRITER: "UNDERWRITER",
  INTAKE: "INTAKE",
} as const;
export type ReviewerRole = (typeof ReviewerRole)[keyof typeof ReviewerRole];

export const ApplicationStatus = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  PROCESSING: "PROCESSING",
  IN_REVIEW: "IN_REVIEW",
  REFERRED_FOR_SANCTION: "REFERRED_FOR_SANCTION",
  REJECTED: "REJECTED",
  FAILED: "FAILED",
} as const;
export type ApplicationStatus = (typeof ApplicationStatus)[keyof typeof ApplicationStatus];

export const SubmissionStatus = {
  PENDING_UPLOAD: "PENDING_UPLOAD",
  RECEIVED: "RECEIVED",
  PROCESSING: "PROCESSING",
  PROCESSED: "PROCESSED",
  FAILED: "FAILED",
  SUPERSEDED: "SUPERSEDED",
} as const;
export type SubmissionStatus = (typeof SubmissionStatus)[keyof typeof SubmissionStatus];

export const SubmissionFileStatus = {
  PENDING_UPLOAD: "PENDING_UPLOAD",
  UPLOADED: "UPLOADED",
  VALID: "VALID",
  INVALID: "INVALID",
} as const;
export type SubmissionFileStatus =
  (typeof SubmissionFileStatus)[keyof typeof SubmissionFileStatus];

export const AnalysisRunStatus = {
  RUNNING: "RUNNING",
  AWAITING_DECISION: "AWAITING_DECISION",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  SUPERSEDED: "SUPERSEDED",
} as const;
export type AnalysisRunStatus = (typeof AnalysisRunStatus)[keyof typeof AnalysisRunStatus];

export const DocumentType = {
  BANK_STATEMENT: "BANK_STATEMENT",
  GST_RETURN: "GST_RETURN",
  ITR: "ITR",
  FINANCIAL_STATEMENT: "FINANCIAL_STATEMENT",
  BUREAU_REPORT: "BUREAU_REPORT",
  KYC: "KYC",
  LOAN_STATEMENT: "LOAN_STATEMENT",
  APPLICATION_FORM: "APPLICATION_FORM",
  OTHER: "OTHER",
  UNKNOWN: "UNKNOWN",
} as const;
export type DocumentType = (typeof DocumentType)[keyof typeof DocumentType];

export const TextMethod = {
  PDF_TEXT: "PDF_TEXT",
  LLM_VISION: "LLM_VISION",
  MIXED: "MIXED",
  NONE: "NONE",
} as const;
export type TextMethod = (typeof TextMethod)[keyof typeof TextMethod];

export const ClassificationMethod = {
  RULE: "RULE",
  LLM: "LLM",
  DECLARED: "DECLARED",
  NONE: "NONE",
} as const;
export type ClassificationMethod =
  (typeof ClassificationMethod)[keyof typeof ClassificationMethod];

export const ExtractionStatus = {
  PENDING: "PENDING",
  EXTRACTED: "EXTRACTED",
  PARTIAL: "PARTIAL",
  FAILED: "FAILED",
  SKIPPED: "SKIPPED",
} as const;
export type ExtractionStatus = (typeof ExtractionStatus)[keyof typeof ExtractionStatus];

export const TxnDirection = {
  CREDIT: "CREDIT",
  DEBIT: "DEBIT",
} as const;
export type TxnDirection = (typeof TxnDirection)[keyof typeof TxnDirection];

export const TxnCategory = {
  OPERATING_REVENUE: "OPERATING_REVENUE",
  OWNER_CAPITAL: "OWNER_CAPITAL",
  LOAN_DISBURSAL: "LOAN_DISBURSAL",
  SELF_TRANSFER: "SELF_TRANSFER",
  RELATED_PARTY_CREDIT: "RELATED_PARTY_CREDIT",
  CASH_DEPOSIT: "CASH_DEPOSIT",
  REFUND_REVERSAL: "REFUND_REVERSAL",
  INTEREST_INCOME: "INTEREST_INCOME",
  OTHER_CREDIT: "OTHER_CREDIT",
  EMI_REPAYMENT: "EMI_REPAYMENT",
  SUPPLIER_PAYMENT: "SUPPLIER_PAYMENT",
  SALARY_PAYROLL: "SALARY_PAYROLL",
  TAX_PAYMENT: "TAX_PAYMENT",
  RENT_UTILITIES: "RENT_UTILITIES",
  CASH_WITHDRAWAL: "CASH_WITHDRAWAL",
  RELATED_PARTY_DEBIT: "RELATED_PARTY_DEBIT",
  SELF_TRANSFER_OUT: "SELF_TRANSFER_OUT",
  BANK_CHARGES: "BANK_CHARGES",
  BOUNCE_RETURN: "BOUNCE_RETURN",
  OTHER_DEBIT: "OTHER_DEBIT",
  UNCLASSIFIED: "UNCLASSIFIED",
} as const;
export type TxnCategory = (typeof TxnCategory)[keyof typeof TxnCategory];

export const Severity = {
  CRITICAL: "CRITICAL",
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
} as const;
export type Severity = (typeof Severity)[keyof typeof Severity];

export const FindingSource = {
  RULE: "RULE",
  AI: "AI",
  SYSTEM: "SYSTEM",
} as const;
export type FindingSource = (typeof FindingSource)[keyof typeof FindingSource];

export const FindingCategory = {
  DECLARED_VS_PROVEN: "DECLARED_VS_PROVEN",
  CROSS_DOCUMENT: "CROSS_DOCUMENT",
  BANKING_BEHAVIOUR: "BANKING_BEHAVIOUR",
  IDENTITY: "IDENTITY",
  COMPLETENESS: "COMPLETENESS",
  POLICY_LIMIT: "POLICY_LIMIT",
  QUALITATIVE: "QUALITATIVE",
  SYSTEM: "SYSTEM",
} as const;
export type FindingCategory = (typeof FindingCategory)[keyof typeof FindingCategory];

export const MetricUnit = {
  INR: "INR",
  RATIO: "RATIO",
  COUNT: "COUNT",
  MONTHS: "MONTHS",
  DAYS: "DAYS",
} as const;
export type MetricUnit = (typeof MetricUnit)[keyof typeof MetricUnit];

export const DecisionType = {
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;
export type DecisionType = (typeof DecisionType)[keyof typeof DecisionType];
```

---

## 2. Core Read & Write Models (`src/lib/types.ts`)

```ts
export interface ReviewerView {
  id: string;
  display_name: string;
  email: string | null;
  role: ReviewerRole;
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
  deactivated_at: string | null;
}

export interface SubmissionSummary {
  id: string;
  version_no: number;
  status: SubmissionStatus;
  page_count: number | null;
}

export interface AnalysisRunSummary {
  id: string;
  status: AnalysisRunStatus;
  risk_tier: number | null; // 1..4
}

export interface DecisionSummary {
  decision: DecisionType;
  reviewer_id: string;
  decided_at: string;
}

export interface ApplicationView {
  id: string;
  external_ref: string | null;
  policy_profile_key: string;
  status: ApplicationStatus;
  business_name: string;
  applicant_name: string;
  declared_pan: string | null;
  declared_gstin: string | null;
  requested_amount: string; // Decimal(18,2) string
  requested_tenure_months: number;
  requested_interest_rate_annual: string | null; // Decimal(9,6) string
  declared_monthly_revenue: string;
  declared_annual_turnover: string | null;
  declared_existing_emi_total: string;
  loan_purpose: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  decided_at: string | null;
  latest_submission: SubmissionSummary | null;
  current_analysis_run: AnalysisRunSummary | null;
  decision: DecisionSummary | null;
}

export interface SubmissionFileView {
  id: string;
  submission_id: string;
  file_index: number;
  storage_key: string;
  original_filename: string | null;
  content_type: "application/pdf" | "image/jpeg" | "image/png";
  declared_doc_type: DocumentType | null;
  status: SubmissionFileStatus;
  file_size_bytes: number | null;
  file_checksum: string | null;
  page_count: number | null;
  first_page_number: number | null;
  failure_code: string | null;
  carried_from_file_id: string | null;
  created_at: string;
}

export interface SubmissionView {
  id: string;
  application_id: string;
  version_no: number;
  status: SubmissionStatus;
  carried_forward_from: string | null;
  file_count: number;
  page_count: number | null;
  set_checksum: string | null;
  failure_code: string | null;
  failure_message: string | null;
  uploaded_by: string;
  created_at: string;
  received_at: string | null;
  processed_at: string | null;
  superseded_at: string | null;
  files: SubmissionFileView[];
}

export interface FindingCitation {
  document_id?: string | null;
  page_number?: number | null;
  transaction_id?: string | null;
  field?: string | null;
  quote?: string | null;
}

export interface FindingView {
  id: string;
  analysis_run_id: string;
  code: string;
  category: FindingCategory;
  severity: Severity;
  source: FindingSource;
  title: string;
  description: string;
  citations: FindingCitation[];
  values: Record<string, string>;
  policy_rule_id: string | null;
  confidence: string | null;
  created_at: string;
}

export interface TierReason {
  source: "SEVERITY" | "RULE" | "SYSTEM";
  ref: string; // finding code, rule id, "NO_FINDINGS", or "TIERING_FAILED"
  tier: 1 | 2 | 3 | 4;
}

export interface ManifestEntry {
  document_id: string;
  doc_type: DocumentType;
  page_start: number;
  page_end: number;
  confidence: string;
  file_id?: string;
  declared_doc_type?: DocumentType | null;
  type_verified?: boolean | null;
  mismatch?: "WHOLE_FILE" | "EXTRA_DOCUMENT" | null;
}

export interface ManifestView {
  entries: ManifestEntry[];
  missing_required_documents: DocumentType[];
  unknown_page_numbers: number[];
  image_only_page_numbers: number[];
  duplicate_files?: Array<{ file_id: string; original_filename?: string | null }>;
}

export interface MetricView {
  metric_key: string;
  period: string | null; // YYYY-MM for monthly series, null for aggregate
  value: string | null; // Decimal string, null if not computable
  unit: MetricUnit;
  details: Record<string, unknown>;
}

export interface PageEvidenceView {
  submission_id: string;
  page_number: number;
  file_id: string;
  source_filename: string | null;
  page_in_file: number;
  page_text: string;
  text_method: TextMethod;
  vision_confidence: string | null;
  detected_type: DocumentType;
  confidence: string;
  method: ClassificationMethod;
}

export interface ReviewerListResponse {
  items: ReviewerView[];
  next_cursor: string | null;
}

export interface PolicyListItem {
  profile_key: string;
  version: string;
  name: string;
  ticket_size: { min: string; max: string };
  tenure_months: { min: number; max: number };
  required_documents: DocumentType[];
}

export interface PolicyProfileContent {
  profile_key: string;
  version: string;
  name: string;
  description?: string | null;
  currency: "INR";
  ticket_size: { min: string; max: string };
  tenure_months: { min: number; max: number };
  default_interest_rate_annual: string;
  required_documents: Array<{ type: DocumentType; severity_if_missing: Severity }>;
  extraction: Record<string, string>;
  metrics: Record<string, string | number | boolean>;
  tolerances: Record<string, string>;
  limits: Record<string, string | number>;
  severity_overrides: Record<string, Severity>;
  ai_findings: Record<string, Severity>;
  tier_rules: Array<{
    id: string;
    description?: string | null;
    when: Record<string, unknown>;
    tier_floor: number;
  }>;
  review: {
    comments_required_from_tier: number;
    sla_hours_by_tier: Record<"1" | "2" | "3" | "4", number>;
  };
}

export interface PolicyDetailView {
  profile_key: string;
  version: string;
  is_active: boolean;
  content_hash: string;
  loaded_at: string;
  content: PolicyProfileContent;
}

export interface ReadinessResponse {
  status: "ready" | "not_ready";
  database: "connected" | "unreachable";
  storage: "connected" | "unreachable";
  checkpointer: "AsyncPostgresSaver" | "MemorySaver" | "uninitialized" | string;
  version: string;
}

export interface AuditEventView {
  seq: number;
  event_id: string;
  event_type: string;
  application_id: string | null;
  analysis_run_id: string | null;
  actor_type: "REVIEWER" | "SYSTEM";
  actor_id: string;
  payload: Record<string, unknown>;
  payload_hash: string;
  prev_hash: string;
  self_hash: string;
  occurred_at: string | null;
}

export interface AuditChainVerifyResponse {
  chain_intact: boolean;
  events_checked: number;
  first_broken_seq: number | null;
  problems: Array<{
    seq: number;
    problem: "HASH_MISMATCH" | "PREV_LINK_MISMATCH" | "PAYLOAD_HASH_MISMATCH" | "SEQ_GAP";
  }>;
}

export interface ApplicationAuditResponse {
  application_id: string;
  events: AuditEventView[];
}

export interface ApplicationAuditVerifyResponse extends AuditChainVerifyResponse {
  application_id: string;
  events: AuditEventView[];
}
```

---

## 3. Client Zod Validation Schemas (`src/lib/schemas.ts`)

Mirrors `LoanApplicationCreate` / `LoanApplicationPatch` in `app/domain/models.py`:
- `PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/`
- `GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/`
- Decimal string regex: `/^\d+(\.\d{1,2})?$/` (or up to 6 decimals for `requested_interest_rate_annual`, strictly `> "0"` and `< "1"`).
- Refinement: when both `declared_pan` and `declared_gstin` are provided, `declared_gstin.slice(2, 12) === declared_pan` else binds Zod field error to `"declared_gstin"` (`FR-03` / `M03 §4.1`).
- Input sanitizing: trims whitespace, uppercases PAN & GSTIN before validation and submission.
