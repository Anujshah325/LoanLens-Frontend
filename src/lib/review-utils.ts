import { formatINR, formatRatioPercent } from "@/lib/format";
import { compareDecimalStrings } from "@/lib/schemas";
import {
  FindingSource,
  Severity,
  TextMethod,
  TxnCategory,
  type FindingView,
  type ManifestEntry,
  type ManifestView,
  type MetricView,
} from "@/lib/types";

const MONEY_SIGN_RE = /^([+-])?(\d+)(?:\.(\d+))?$/;

/**
 * Convert an INR decimal string into exact scaled integer paise (BigInt) without float loss (FR-07).
 */
export function parsePaiseBigInt(raw: string | number | null | undefined): bigint | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  const str = String(raw).trim();
  if (!str) {
    return null;
  }
  const match = MONEY_SIGN_RE.exec(str);
  if (!match) {
    return null;
  }
  const sign = match[1] === "-" ? -1n : 1n;
  const intPart = BigInt(match[2] ?? "0");
  const fracRaw = (match[3] ?? "").padEnd(3, "0");
  let paise = BigInt(fracRaw.slice(0, 2));
  if (Number(fracRaw[2] ?? "0") >= 5) {
    paise += 1n;
  }
  return sign * (intPart * 100n + paise);
}

function paiseToDecimalString(paise: bigint): string {
  const neg = paise < 0n;
  const abs = neg ? -paise : paise;
  const intPart = abs / 100n;
  const fracPart = (abs % 100n).toString().padStart(2, "0");
  return `${neg ? "-" : ""}${intPart.toString()}.${fracPart}`;
}

export interface MoneyDeltaResult {
  diffInr: string;
  diffPct: string | null;
  direction: "above" | "below" | "equal";
}

/**
 * Compute exact variance: observed - declared and percentage ((observed - declared) / declared * 100).
 * Uses strictly BigInt paise arithmetic — zero JS IEEE-754 floats (FR-07).
 */
export function computeMoneyDelta(
  declaredRaw: string | number | null | undefined,
  observedRaw: string | number | null | undefined,
): MoneyDeltaResult | null {
  const declared = parsePaiseBigInt(declaredRaw);
  const observed = parsePaiseBigInt(observedRaw);
  if (declared === null || observed === null) {
    return null;
  }
  const diff = observed - declared;
  const direction: MoneyDeltaResult["direction"] =
    diff > 0n ? "above" : diff < 0n ? "below" : "equal";

  let diffPct: string | null = null;
  if (declared > 0n) {
    // 1 decimal place percentage with HALF_UP rounding via tenths * 1000
    const absDiff = diff < 0n ? -diff : diff;
    const tenthsNumerator = absDiff * 1000n;
    const roundedTenths = (tenthsNumerator + declared / 2n) / declared;
    const whole = roundedTenths / 10n;
    const tenth = roundedTenths % 10n;
    const sign = diff < 0n ? "-" : diff > 0n ? "+" : "";
    diffPct = `${sign}${whole.toString()}.${tenth.toString()}`;
  }

  return {
    diffInr: paiseToDecimalString(diff),
    diffPct,
    direction,
  };
}

export function readMetricValue(
  keyMetrics: Record<string, string | number | null | undefined>,
  key: string,
): string | null {
  const val = keyMetrics[key];
  if (val === null || val === undefined) {
    return null;
  }
  return String(val);
}

export function compareMetricStrings(a: string | null, b: string | null): number | null {
  const pa = parsePaiseBigInt(a);
  const pb = parsePaiseBigInt(b);
  if (pa === null || pb === null) {
    return null;
  }
  if (pa > pb) return 1;
  if (pa < pb) return -1;
  return 0;
}

export interface MonthlyCashflowPoint {
  period: string;
  operatingNum: number;
  nonOperatingNum: number;
  cashDepositsNum: number;
  unclassifiedNum: number;
  operatingRaw: string;
  nonOperatingRaw: string;
  cashDepositsRaw: string;
  unclassifiedRaw: string;
}

function toChartDisplayAmount(raw: string): number {
  const paise = parsePaiseBigInt(raw);
  if (paise === null) {
    return 0;
  }
  return Number(paise) / 100;
}

export function buildMonthlyCashflowSeries(metrics: MetricView[]): MonthlyCashflowPoint[] {
  const byPeriod = new Map<
    string,
    {
      operatingRaw: string;
      nonOperatingRaw: string;
      cashDepositsRaw: string;
      unclassifiedRaw: string;
    }
  >();

  for (const m of metrics) {
    if (!m.period || m.value === null) {
      continue;
    }
    const existing = byPeriod.get(m.period) ?? {
      operatingRaw: "0.00",
      nonOperatingRaw: "0.00",
      cashDepositsRaw: "0.00",
      unclassifiedRaw: "0.00",
    };

    if (m.metric_key === "monthly_operating_credits") {
      existing.operatingRaw = m.value;
    } else if (m.metric_key === "monthly_non_operating_credits") {
      existing.nonOperatingRaw = m.value;
    } else if (m.metric_key === "monthly_cash_deposits") {
      existing.cashDepositsRaw = m.value;
    } else if (m.metric_key === "monthly_unclassified_credits") {
      existing.unclassifiedRaw = m.value;
    } else {
      continue;
    }
    byPeriod.set(m.period, existing);
  }

  return Array.from(byPeriod.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, vals]) => ({
      period,
      operatingNum: toChartDisplayAmount(vals.operatingRaw),
      nonOperatingNum: toChartDisplayAmount(vals.nonOperatingRaw),
      cashDepositsNum: toChartDisplayAmount(vals.cashDepositsRaw),
      unclassifiedNum: toChartDisplayAmount(vals.unclassifiedRaw),
      ...vals,
    }));
}

export function getManifestEntries(manifest: ManifestView | undefined): ManifestEntry[] {
  if (!manifest) {
    return [];
  }
  return manifest.entries ?? manifest.documents ?? [];
}

export function countVisionPages(manifest: ManifestView | undefined): number {
  const entries = getManifestEntries(manifest);
  let count = 0;
  for (const doc of entries) {
    if (doc.text_method === TextMethod.LLM_VISION || doc.text_method === TextMethod.MIXED) {
      count += Math.max(0, doc.page_end - doc.page_start + 1);
    }
  }
  return count;
}

export function hasSystemDegradation(findings: FindingView[]): boolean {
  return findings.some(
    (f) => f.source === FindingSource.SYSTEM || f.code.startsWith("FND_SYS_"),
  );
}

const SEVERITY_SORT_RANK: Record<Severity, number> = {
  [Severity.CRITICAL]: 4,
  [Severity.HIGH]: 3,
  [Severity.MEDIUM]: 2,
  [Severity.LOW]: 1,
};

export function sortFindingsBySeverity(findings: readonly FindingView[]): FindingView[] {
  return [...findings].sort((a, b) => {
    const rankDiff = (SEVERITY_SORT_RANK[b.severity] ?? 0) - (SEVERITY_SORT_RANK[a.severity] ?? 0);
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return a.code.localeCompare(b.code);
  });
}

export function countFindingsBySeverity(
  findings: readonly FindingView[],
): Record<Severity, number> {
  const counts: Record<Severity, number> = {
    [Severity.CRITICAL]: 0,
    [Severity.HIGH]: 0,
    [Severity.MEDIUM]: 0,
    [Severity.LOW]: 0,
  };
  for (const item of findings) {
    counts[item.severity] = (counts[item.severity] ?? 0) + 1;
  }
  return counts;
}

const PLAIN_DECIMAL_RE = /^[+-]?\d+(?:\.\d+)?$/;
const RATIO_KEY_RE = /(?:^|_)(?:ratio|foir|share|confidence)(?:_|$)/i;
const PCT_KEY_RE = /(?:^|_)(?:pct|percent|percentage|variance_pct)(?:_|$)/i;
const COUNT_KEY_RE = /(?:^|_)(?:count|days|months|pages|page|tier|batches)(?:_|$)/i;
const MONEY_KEY_RE =
  /(?:amount|revenue|turnover|emi|balance|credit|debit|deposit|inflow|outflow|declared|observed|limit|ticket)/i;

export function formatFindingValue(key: string, raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "—";
  }
  if (trimmed.endsWith("%") || trimmed.startsWith("₹") || !PLAIN_DECIMAL_RE.test(trimmed)) {
    return trimmed;
  }
  if (COUNT_KEY_RE.test(key)) {
    return trimmed;
  }
  if (RATIO_KEY_RE.test(key)) {
    return formatRatioPercent(trimmed, 1);
  }
  if (PCT_KEY_RE.test(key)) {
    if (/^[+-]?(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(trimmed) && /\.\d{3,}$/.test(trimmed)) {
      return formatRatioPercent(trimmed, 1);
    }
    return `${trimmed}%`;
  }
  if (MONEY_KEY_RE.test(key)) {
    return formatINR(trimmed);
  }
  return trimmed;
}

export interface QuoteTextSegment {
  text: string;
  highlighted: boolean;
}

/**
 * Splits untrusted page text around case-insensitive matches of a citation quote
 * without using regex construction or HTML injection (FR-14).
 */
export function splitHighlightedQuote(
  pageText: string,
  quote: string | null | undefined,
): QuoteTextSegment[] {
  const needle = quote?.trim();
  if (!needle) {
    return [{ text: pageText, highlighted: false }];
  }

  const lowerHaystack = pageText.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  const segments: QuoteTextSegment[] = [];
  let cursor = 0;

  while (cursor < pageText.length) {
    const matchIndex = lowerHaystack.indexOf(lowerNeedle, cursor);
    if (matchIndex === -1) {
      segments.push({ text: pageText.slice(cursor), highlighted: false });
      break;
    }
    if (matchIndex > cursor) {
      segments.push({ text: pageText.slice(cursor, matchIndex), highlighted: false });
    }
    const matchEnd = matchIndex + needle.length;
    segments.push({ text: pageText.slice(matchIndex, matchEnd), highlighted: true });
    cursor = matchEnd;
  }

  return segments.length > 0 ? segments : [{ text: pageText, highlighted: false }];
}

export const CREDIT_TXN_CATEGORIES: readonly TxnCategory[] = [
  TxnCategory.OPERATING_REVENUE,
  TxnCategory.OWNER_CAPITAL,
  TxnCategory.LOAN_DISBURSAL,
  TxnCategory.SELF_TRANSFER,
  TxnCategory.RELATED_PARTY_CREDIT,
  TxnCategory.CASH_DEPOSIT,
  TxnCategory.REFUND_REVERSAL,
  TxnCategory.INTEREST_INCOME,
  TxnCategory.OTHER_CREDIT,
];

export const DEBIT_TXN_CATEGORIES: readonly TxnCategory[] = [
  TxnCategory.EMI_REPAYMENT,
  TxnCategory.SUPPLIER_PAYMENT,
  TxnCategory.SALARY_PAYROLL,
  TxnCategory.TAX_PAYMENT,
  TxnCategory.RENT_UTILITIES,
  TxnCategory.CASH_WITHDRAWAL,
  TxnCategory.RELATED_PARTY_DEBIT,
  TxnCategory.SELF_TRANSFER_OUT,
  TxnCategory.BANK_CHARGES,
  TxnCategory.BOUNCE_RETURN,
  TxnCategory.OTHER_DEBIT,
];

export const OWNER_SELF_TRANSFER_CATEGORIES: readonly TxnCategory[] = [
  TxnCategory.OWNER_CAPITAL,
  TxnCategory.SELF_TRANSFER,
  TxnCategory.SELF_TRANSFER_OUT,
];

const TXN_CATEGORY_LABELS: Record<TxnCategory, string> = {
  [TxnCategory.OPERATING_REVENUE]: "Operating Revenue",
  [TxnCategory.OWNER_CAPITAL]: "Owner Capital",
  [TxnCategory.LOAN_DISBURSAL]: "Loan Disbursal",
  [TxnCategory.SELF_TRANSFER]: "Self Transfer (In)",
  [TxnCategory.RELATED_PARTY_CREDIT]: "Related Party Credit",
  [TxnCategory.CASH_DEPOSIT]: "Cash Deposit",
  [TxnCategory.REFUND_REVERSAL]: "Refund / Reversal",
  [TxnCategory.INTEREST_INCOME]: "Interest Income",
  [TxnCategory.OTHER_CREDIT]: "Other Credit",
  [TxnCategory.EMI_REPAYMENT]: "EMI Repayment",
  [TxnCategory.SUPPLIER_PAYMENT]: "Supplier Payment",
  [TxnCategory.SALARY_PAYROLL]: "Salary & Payroll",
  [TxnCategory.TAX_PAYMENT]: "Tax Payment",
  [TxnCategory.RENT_UTILITIES]: "Rent & Utilities",
  [TxnCategory.CASH_WITHDRAWAL]: "Cash Withdrawal",
  [TxnCategory.RELATED_PARTY_DEBIT]: "Related Party Debit",
  [TxnCategory.SELF_TRANSFER_OUT]: "Self Transfer (Out)",
  [TxnCategory.BANK_CHARGES]: "Bank Charges",
  [TxnCategory.BOUNCE_RETURN]: "Bounce / Return",
  [TxnCategory.OTHER_DEBIT]: "Other Debit",
  [TxnCategory.UNCLASSIFIED]: "Unclassified",
};

export function formatTxnCategoryLabel(category: TxnCategory): string {
  return TXN_CATEGORY_LABELS[category] ?? category;
}

export const PHASE_23_METRIC_KEYS: readonly string[] = [
  "gst_turnover_window_total",
  "gst_to_bank_ratio",
  "gst_filing_gap_count",
  "gst_late_filing_count",
  "itr_latest_turnover",
  "itr_latest_total_income",
  "itr_to_gst_annual_ratio",
  "declared_vs_gst_annual_ratio",
  "dscr",
  "financials_to_gst_revenue_ratio",
  "leverage_ratio",
  "current_ratio",
  "bureau_max_dpd_12m",
  "bureau_active_accounts",
  "bureau_enquiries_6m",
  "bureau_emi_total",
];

/**
 * Look up an aggregate metric value from `/review.key_metrics` first, falling back to
 * aggregate rows (`period === null`) in `/metrics`.
 */
export function readResolvedMetric(
  keyMetrics: Record<string, string | number | null | undefined>,
  metrics: readonly MetricView[],
  key: string,
): string | null {
  const fromSummary = readMetricValue(keyMetrics, key);
  if (fromSummary !== null) {
    return fromSummary;
  }
  const match = metrics.find(
    (m) => m.period === null && m.metric_key === key && m.value !== null,
  );
  return match?.value ?? null;
}

export interface GstVsBankMonthRow {
  period: string;
  gstTurnoverRaw: string | null;
  bankOperatingRaw: string | null;
  deltaInr: string | null;
  deltaPct: string | null;
  direction: "above" | "below" | "equal" | null;
}

/**
 * Align Phase 2 `monthly_gst_turnover` against Phase 1 `monthly_operating_credits` by YYYY-MM period
 * using exact BigInt paise deltas (FR-07). Returns `[]` when no GST monthly series exists.
 */
export function buildGstVsBankSeries(metrics: readonly MetricView[]): GstVsBankMonthRow[] {
  const hasGstSeries = metrics.some(
    (m) => m.period !== null && m.metric_key === "monthly_gst_turnover" && m.value !== null,
  );
  if (!hasGstSeries) {
    return [];
  }

  const byPeriod = new Map<
    string,
    { gstTurnoverRaw: string | null; bankOperatingRaw: string | null }
  >();

  for (const m of metrics) {
    if (!m.period || m.value === null) {
      continue;
    }
    if (m.metric_key !== "monthly_gst_turnover" && m.metric_key !== "monthly_operating_credits") {
      continue;
    }
    const existing = byPeriod.get(m.period) ?? {
      gstTurnoverRaw: null,
      bankOperatingRaw: null,
    };
    if (m.metric_key === "monthly_gst_turnover") {
      existing.gstTurnoverRaw = m.value;
    } else {
      existing.bankOperatingRaw = m.value;
    }
    byPeriod.set(m.period, existing);
  }

  return Array.from(byPeriod.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, pair]) => {
      const delta = computeMoneyDelta(pair.bankOperatingRaw, pair.gstTurnoverRaw);
      return {
        period,
        gstTurnoverRaw: pair.gstTurnoverRaw,
        bankOperatingRaw: pair.bankOperatingRaw,
        deltaInr: delta?.diffInr ?? null,
        deltaPct: delta?.diffPct ?? null,
        direction: delta?.direction ?? null,
      };
    });
}

export function isCrossDocOrBureauFinding(finding: FindingView): boolean {
  return (
    finding.code.startsWith("FND_XDOC_") ||
    finding.code === "FND_POL_DSCR_BELOW_MIN" ||
    finding.code === "FND_POL_BUREAU_DPD" ||
    finding.code === "FND_POL_BUREAU_ENQUIRIES"
  );
}

export function countCrossDocAndAiSignals(findings: readonly FindingView[]): number {
  let count = 0;
  for (const f of findings) {
    if (f.source === FindingSource.AI || isCrossDocOrBureauFinding(f)) {
      count += 1;
    }
  }
  return count;
}

export function hasPhase23Signals(
  keyMetrics: Record<string, string | number | null | undefined>,
  metrics: readonly MetricView[],
  findings: readonly FindingView[],
): boolean {
  if (countCrossDocAndAiSignals(findings) > 0) {
    return true;
  }
  if (metrics.some((m) => m.period !== null && m.metric_key === "monthly_gst_turnover")) {
    return true;
  }
  return PHASE_23_METRIC_KEYS.some((key) => readResolvedMetric(keyMetrics, metrics, key) !== null);
}

/**
 * Pure decimal comparison helper for non-negative policy limits/ratios without JS floats (FR-07).
 */
export function compareDecimalMetricStrings(a: string, b: string): number {
  return compareDecimalStrings(a.trim(), b.trim());
}
