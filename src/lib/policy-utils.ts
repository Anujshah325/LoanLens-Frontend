import { formatINR, formatRatioPercent } from "@/lib/format";

const OP_SYMBOLS: Record<string, string> = {
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  eq: "=",
  ne: "≠",
};

const DOC_TYPE_LABELS: Record<string, string> = {
  BANK_STATEMENT: "Bank Statement",
  GST_RETURN: "GST Return",
  ITR: "Income Tax Return (ITR)",
  FINANCIAL_STATEMENT: "Financial Statement",
  BUREAU_REPORT: "Credit Bureau Report",
  KYC: "KYC Identity",
  LOAN_STATEMENT: "Existing Loan Statement",
  APPLICATION_FORM: "Application Form",
  OTHER: "Other Document",
  UNKNOWN: "Unknown",
};

export function formatDocTypeLabel(docType: string): string {
  return DOC_TYPE_LABELS[docType] ?? docType.replace(/_/g, " ");
}

/**
 * Translate a declarative Policy Condition JSON node (M11 §3.1) into plain English.
 * Never executes arbitrary expressions (D-019 / R-18).
 */
export function describePolicyCondition(node: Record<string, unknown>, depth = 0): string {
  if (depth > 4) {
    return "Nested condition";
  }

  if (typeof node.metric === "string" && typeof node.op === "string" && node.value !== undefined) {
    const op = OP_SYMBOLS[node.op] ?? node.op;
    return `${node.metric} ${op} ${String(node.value)}`;
  }

  if (typeof node.finding_code === "string") {
    return `Finding ${node.finding_code} is present`;
  }

  if (typeof node.finding_category === "string") {
    return `Any ${node.finding_category} finding`;
  }

  if (typeof node.finding_severity_at_least === "string") {
    return `Any finding with severity ≥ ${node.finding_severity_at_least}`;
  }

  if (Array.isArray(node.all)) {
    const parts = node.all
      .filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null)
      .map((c) => describePolicyCondition(c, depth + 1));
    return parts.length > 0 ? `(${parts.join(" AND ")})` : "All conditions";
  }

  if (Array.isArray(node.any)) {
    const parts = node.any
      .filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null)
      .map((c) => describePolicyCondition(c, depth + 1));
    return parts.length > 0 ? `(${parts.join(" OR ")})` : "Any condition";
  }

  return "Custom condition";
}

type ParamDisplayKind = "ratio_pct" | "pct_raw" | "inr" | "raw";

const PARAM_KINDS: Record<string, ParamDisplayKind> = {
  foir_max: "ratio_pct",
  foir_critical: "ratio_pct",
  non_operating_credit_ratio_max: "ratio_pct",
  cash_deposit_ratio_max: "ratio_pct",
  revenue_volatility_max: "ratio_pct",
  customer_concentration_max: "ratio_pct",
  unclassified_ratio_max: "ratio_pct",
  balance_ok_min: "ratio_pct",
  balance_ok_partial_min: "ratio_pct",
  income_margin_ratio: "ratio_pct",
  round_trip_min_amount: "inr",
  citation_min_amount: "inr",
  emi_abs: "inr",
  declared_revenue_pct: "pct_raw",
  declared_revenue_critical_pct: "pct_raw",
  emi_amount_tolerance_pct: "pct_raw",
  emi_pct: "pct_raw",
  round_trip_tolerance_pct: "pct_raw",
  declared_turnover_pct: "pct_raw",
  itr_gst_pct: "pct_raw",
  financials_gst_pct: "pct_raw",
};

export function formatPolicyParamValue(key: string, value: string | number | boolean): string {
  if (typeof value === "boolean") {
    return value ? "Yes (Enabled)" : "No (Conservative)";
  }
  const str = String(value);
  const kind = PARAM_KINDS[key] ?? "raw";
  if (kind === "ratio_pct") {
    return formatRatioPercent(str, 1);
  }
  if (kind === "pct_raw") {
    return `${str}%`;
  }
  if (kind === "inr") {
    return formatINR(str);
  }
  return str;
}
