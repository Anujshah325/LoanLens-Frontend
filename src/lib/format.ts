const EMPTY_PLACEHOLDER = "—";
const DECIMAL_RE = /^([+-])?(\d+)(?:\.(\d+))?$/;

/**
 * Pure string Decimal HALF_UP rounder for positive digit strings without converting to JS float.
 * Guarantees zero IEEE-754 precision drift even for 18-digit INR amounts (FR-07).
 */
function roundDigitsHalfUp(
  intPartRaw: string,
  fracPartRaw: string,
  targetDecimals: number,
): { intPart: string; fracPart: string } {
  const intTrimmed = intPartRaw.replace(/^0+(?=\d)/, "") || "0";
  const intDigits = intTrimmed.split("").map((d) => Number(d));
  const paddedFrac = fracPartRaw.padEnd(targetDecimals + 1, "0");
  const keptFrac = paddedFrac.slice(0, targetDecimals).split("").map((d) => Number(d));
  const guardDigit = Number(paddedFrac[targetDecimals] ?? "0");

  let carry = guardDigit >= 5 ? 1 : 0;

  for (let i = keptFrac.length - 1; i >= 0 && carry > 0; i--) {
    const sum = (keptFrac[i] ?? 0) + carry;
    keptFrac[i] = sum % 10;
    carry = Math.floor(sum / 10);
  }

  for (let i = intDigits.length - 1; i >= 0 && carry > 0; i--) {
    const sum = (intDigits[i] ?? 0) + carry;
    intDigits[i] = sum % 10;
    carry = Math.floor(sum / 10);
  }

  if (carry > 0) {
    intDigits.unshift(carry);
  }

  return {
    intPart: intDigits.join(""),
    fracPart: keptFrac.join(""),
  };
}

/**
 * Apply Indian 2-2-3 lakh/crore comma grouping strictly on a digit string.
 */
function groupIndianDigits(digits: string): string {
  if (digits.length <= 3) {
    return digits;
  }
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${groupedRest},${lastThree}`;
}

export interface FormatInrOptions {
  decimals?: number;
  showSymbol?: boolean;
  emptyText?: string;
}

/**
 * Format a Decimal money string into Indian Rupee grouping without float math (FR-07).
 * Example: "1500000.00" -> "₹15,00,000.00", "-25000.5" -> "-₹25,000.50"
 */
export function formatINR(
  value: string | null | undefined,
  options: FormatInrOptions = {},
): string {
  const { decimals = 2, showSymbol = true, emptyText = EMPTY_PLACEHOLDER } = options;
  if (value === null || value === undefined) {
    return emptyText;
  }
  const cleaned = value.trim();
  if (!cleaned) {
    return emptyText;
  }
  const match = DECIMAL_RE.exec(cleaned);
  if (!match) {
    return emptyText;
  }

  const isNegative = match[1] === "-";
  const intRaw = match[2] ?? "0";
  const fracRaw = match[3] ?? "";

  const { intPart, fracPart } = roundDigitsHalfUp(intRaw, fracRaw, decimals);
  const isAllZero = /^0+$/.test(intPart) && (fracPart === "" || /^0+$/.test(fracPart));
  const groupedInt = groupIndianDigits(intPart);
  const decimalSuffix = decimals > 0 ? `.${fracPart}` : "";
  const prefix = `${isNegative && !isAllZero ? "-" : ""}${showSymbol ? "₹" : ""}`;
  return `${prefix}${groupedInt}${decimalSuffix}`;
}

/**
 * Format a ratio Decimal string (0..1+) as a percentage using pure string decimal-point shifting.
 * Example: "0.612000" -> "61.2%", "0.50" -> "50.0%", "1.2555" (decimals=1) -> "125.6%"
 */
export function formatRatioPercent(
  value: string | null | undefined,
  decimals = 1,
  emptyText = EMPTY_PLACEHOLDER,
): string {
  if (value === null || value === undefined) {
    return emptyText;
  }
  const cleaned = value.trim();
  if (!cleaned) {
    return emptyText;
  }
  const match = DECIMAL_RE.exec(cleaned);
  if (!match) {
    return emptyText;
  }

  const isNegative = match[1] === "-";
  const intRaw = match[2] ?? "0";
  const fracRaw = match[3] ?? "";

  // Multiply by 100 purely by shifting 2 fractional digits into integer part
  const paddedFrac = fracRaw.padEnd(2, "0");
  const shiftedInt = `${intRaw}${paddedFrac.slice(0, 2)}`;
  const shiftedFrac = paddedFrac.slice(2);

  const { intPart, fracPart } = roundDigitsHalfUp(shiftedInt, shiftedFrac, decimals);
  const isAllZero = /^0+$/.test(intPart) && (fracPart === "" || /^0+$/.test(fracPart));
  const sign = isNegative && !isAllZero ? "-" : "";
  const decimalSuffix = decimals > 0 ? `.${fracPart}` : "";
  return `${sign}${intPart}${decimalSuffix}%`;
}

export function shortUuid(value: string | null | undefined, length = 8): string {
  if (!value) {
    return EMPTY_PLACEHOLDER;
  }
  return value.slice(0, length);
}

export function shortChecksum(value: string | null | undefined, length = 12): string {
  if (!value) {
    return EMPTY_PLACEHOLDER;
  }
  return value.slice(0, length);
}

const UTC_DATE_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const UTC_TIME_FMT = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

export function formatUtcTimestamp(
  iso: string | null | undefined,
  emptyText = EMPTY_PLACEHOLDER,
): string {
  if (!iso) {
    return emptyText;
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return emptyText;
  }
  return `${UTC_DATE_FMT.format(date)}, ${UTC_TIME_FMT.format(date)} UTC`;
}

export function formatBusinessDate(
  dateStr: string | null | undefined,
  emptyText = EMPTY_PLACEHOLDER,
): string {
  if (!dateStr) {
    return emptyText;
  }
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T00:00:00Z` : dateStr;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return emptyText;
  }
  return UTC_DATE_FMT.format(date);
}

export function formatRelativeAge(
  iso: string | null | undefined,
  nowMs: number = Date.now(),
  emptyText = EMPTY_PLACEHOLDER,
): string {
  if (!iso) {
    return emptyText;
  }
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) {
    return emptyText;
  }
  const diffMinutes = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMinutes < 1) {
    return "just now";
  }
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}
