import { z } from "zod";

import type { ApplicationView, PolicyListItem } from "@/lib/types";

/** Mirrors the API's sanity bound (backend MAX_TENURE_MONTHS, 50 years). */
export const MAX_TENURE_MONTHS = 600;

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const DECIMAL_STRING_RE = /^\d+(?:\.\d+)?$/;
const WHOLE_INT_RE = /^\d+$/;

export function compareDecimalStrings(a: string, b: string): number {
  const [aIntRaw = "0", aFracRaw = ""] = a.split(".");
  const [bIntRaw = "0", bFracRaw = ""] = b.split(".");
  const aInt = aIntRaw.replace(/^0+(?=\d)/, "") || "0";
  const bInt = bIntRaw.replace(/^0+(?=\d)/, "") || "0";
  if (aInt.length !== bInt.length) {
    return aInt.length > bInt.length ? 1 : -1;
  }
  if (aInt !== bInt) {
    return aInt > bInt ? 1 : -1;
  }
  const maxFrac = Math.max(aFracRaw.length, bFracRaw.length);
  const aFrac = aFracRaw.padEnd(maxFrac, "0");
  const bFrac = bFracRaw.padEnd(maxFrac, "0");
  if (aFrac === bFrac) {
    return 0;
  }
  return aFrac > bFrac ? 1 : -1;
}

function emptyToNull(val: unknown): unknown {
  if (typeof val !== "string") {
    return val;
  }
  const trimmed = val.trim();
  return trimmed === "" ? null : trimmed;
}

function uppercaseTrimmedOrNull(val: unknown): unknown {
  const normalized = emptyToNull(val);
  return typeof normalized === "string" ? normalized.toUpperCase() : normalized;
}

function isValidMoneyString(v: string, allowZero: boolean): boolean {
  const trimmed = v.trim();
  if (!DECIMAL_STRING_RE.test(trimmed)) {
    return false;
  }
  const [intPart = "", fracPart = ""] = trimmed.split(".");
  if (intPart.length + fracPart.length > 18 || fracPart.length > 2) {
    return false;
  }
  return allowZero || compareDecimalStrings(trimmed, "0") > 0;
}

function isValidAnnualRate(v: string): boolean {
  const trimmed = v.trim();
  if (!DECIMAL_STRING_RE.test(trimmed)) {
    return false;
  }
  const [intPart = "", fracPart = ""] = trimmed.split(".");
  if (intPart.length + fracPart.length > 9 || fracPart.length > 6) {
    return false;
  }
  return compareDecimalStrings(trimmed, "0") > 0 && compareDecimalStrings(trimmed, "1") < 0;
}

const PERCENT_INPUT_RE = /^\d{1,3}(?:\.\d{1,4})?$/;

/**
 * People type interest as a percentage ("16.5"); the API stores a ratio string ("0.165000").
 * Both conversions only move the decimal point inside the string (FR-07: no float maths).
 */
export function percentToRatioString(percent: string): string | null {
  const trimmed = percent.trim();
  if (!PERCENT_INPUT_RE.test(trimmed)) {
    return null;
  }
  const [intPart = "0", fracPart = ""] = trimmed.split(".");
  // percent with 4 decimals == ratio with 6 decimals: same digits, point moves 2 places left.
  const digits = (intPart + fracPart.padEnd(4, "0")).replace(/^0+/, "").padStart(7, "0");
  return `${digits.slice(0, -6)}.${digits.slice(-6)}`;
}

export function ratioToPercentString(ratio: string | null | undefined): string {
  const trimmed = (ratio ?? "").trim();
  if (!trimmed) {
    return "";
  }
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(trimmed);
  if (!match) {
    return trimmed;
  }
  const digits = (match[1]! + (match[2] ?? "").padEnd(6, "0")).replace(/^0+/, "").padStart(5, "0");
  const whole = digits.slice(0, -4).replace(/^0+(?=\d)/, "");
  const frac = digits.slice(-4).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole;
}

function isValidPercentRate(v: string): boolean {
  const ratio = percentToRatioString(v);
  return ratio !== null && isValidAnnualRate(ratio);
}

function moneyStringSchema(options: { allowZero: boolean; required: boolean; label: string }) {
  const base = z
    .string({ error: `${options.label} is required.` })
    .trim()
    .refine((v) => DECIMAL_STRING_RE.test(v), {
      message: `${options.label} must be a valid positive decimal string (e.g. "500000.00").`,
    })
    .refine(
      (v) => {
        const [intPart = "", fracPart = ""] = v.split(".");
        return intPart.length + fracPart.length <= 18 && fracPart.length <= 2;
      },
      { message: `${options.label} allows at most 18 digits and 2 decimal places.` },
    )
    .refine((v) => options.allowZero || compareDecimalStrings(v, "0") > 0, {
      message: `${options.label} must be greater than 0.`,
    });

  if (options.required) {
    return base;
  }

  return z.preprocess(emptyToNull, base.nullable());
}

const optionalRateSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .refine((v) => DECIMAL_STRING_RE.test(v), {
      message: 'Interest rate must be a decimal ratio string (e.g. "0.165000").',
    })
    .refine(
      (v) => {
        const [intPart = "", fracPart = ""] = v.split(".");
        return intPart.length + fracPart.length <= 9 && fracPart.length <= 6;
      },
      { message: "Interest rate allows at most 6 decimal places." },
    )
    .refine((v) => compareDecimalStrings(v, "0") > 0 && compareDecimalStrings(v, "1") < 0, {
      message: "Interest rate must be strictly between 0 and 1 (annual ratio).",
    })
    .nullable(),
);

export const loanApplicationFormSchema = z
  .object({
    external_ref: z.preprocess(
      emptyToNull,
      z.string().max(100, "Max 100 characters.").nullable(),
    ),
    policy_profile_key: z
      .string()
      .trim()
      .min(1, "Select a policy profile.")
      .max(100, "Max 100 characters."),
    business_name: z
      .string()
      .trim()
      .min(1, "Business name is required.")
      .max(300, "Max 300 characters."),
    applicant_name: z
      .string()
      .trim()
      .min(1, "Applicant name is required.")
      .max(200, "Max 200 characters."),
    declared_pan: z.preprocess(
      uppercaseTrimmedOrNull,
      z
        .string()
        .regex(PAN_REGEX, "PAN must match ^[A-Z]{5}[0-9]{4}[A-Z]$ (e.g. ABCDE1234F).")
        .nullable(),
    ),
    declared_gstin: z.preprocess(
      uppercaseTrimmedOrNull,
      z.string().regex(GSTIN_REGEX, "GSTIN must be a valid 15-character GSTIN.").nullable(),
    ),
    requested_amount: moneyStringSchema({
      allowZero: false,
      required: true,
      label: "Requested amount",
    }),
    requested_tenure_months: z
      .number({ error: "Tenure must be a whole number of months." })
      .int("Tenure must be a whole number.")
      .positive("Tenure must be greater than 0.")
      .max(MAX_TENURE_MONTHS, `Tenure can be at most ${MAX_TENURE_MONTHS} months.`),
    requested_interest_rate_annual: optionalRateSchema,
    declared_monthly_revenue: moneyStringSchema({
      allowZero: true,
      required: true,
      label: "Declared monthly revenue",
    }),
    declared_annual_turnover: moneyStringSchema({
      allowZero: true,
      required: false,
      label: "Declared annual turnover",
    }),
    declared_existing_emi_total: moneyStringSchema({
      allowZero: true,
      required: true,
      label: "Declared existing EMI total",
    }),
    loan_purpose: z.preprocess(
      emptyToNull,
      z.string().max(500, "Max 500 characters.").nullable(),
    ),
  })
  .superRefine((data, ctx) => {
    if (data.declared_pan && data.declared_gstin) {
      if (data.declared_gstin.slice(2, 12) !== data.declared_pan) {
        ctx.addIssue({
          code: "custom",
          path: ["declared_gstin"],
          message: "declared_gstin characters 3-12 must match declared_pan.",
        });
      }
    }
  });

export type LoanApplicationFormValues = z.infer<typeof loanApplicationFormSchema>;

/**
 * Pure string-backed form schema for react-hook-form inputs so Zod input === output
 * without coercing monetary strings into floats (FR-07).
 */
export const loanApplicationInputSchema = z
  .object({
    external_ref: z.string().max(100, "Max 100 characters."),
    policy_profile_key: z.string().trim().min(1, "Select a policy profile.").max(100),
    business_name: z
      .string()
      .trim()
      .min(1, "Business name is required.")
      .max(300, "Max 300 characters."),
    applicant_name: z
      .string()
      .trim()
      .min(1, "Applicant name is required.")
      .max(200, "Max 200 characters."),
    declared_pan: z
      .string()
      .refine((v) => v.trim() === "" || PAN_REGEX.test(v.trim().toUpperCase()), {
        message: "PAN must match ^[A-Z]{5}[0-9]{4}[A-Z]$ (e.g. ABCDE1234F).",
      }),
    declared_gstin: z
      .string()
      .refine((v) => v.trim() === "" || GSTIN_REGEX.test(v.trim().toUpperCase()), {
        message: "GSTIN must be a valid 15-character GSTIN.",
      }),
    requested_amount: z
      .string()
      .trim()
      .min(1, "Requested amount is required.")
      .refine((v) => isValidMoneyString(v, false), {
        message: 'Requested amount must be > 0 (max 2 decimal places, e.g. "1500000.00").',
      }),
    requested_tenure_months: z
      .string()
      .trim()
      .min(1, "Tenure is required.")
      .refine((v) => WHOLE_INT_RE.test(v) && Number(v) > 0 && Number(v) <= MAX_TENURE_MONTHS, {
        message: `Tenure must be a whole number of months from 1 to ${MAX_TENURE_MONTHS}.`,
      }),
    // Entered as a percentage (e.g. "16.5"); converted to the API ratio on submit.
    requested_interest_rate_annual: z
      .string()
      .refine((v) => v.trim() === "" || isValidPercentRate(v), {
        message: "Enter the yearly rate as a percentage between 0 and 100, e.g. 16.5.",
      }),
    declared_monthly_revenue: z
      .string()
      .trim()
      .min(1, "Declared monthly revenue is required.")
      .refine((v) => isValidMoneyString(v, true), {
        message: "Monthly revenue must be >= 0 (max 2 decimal places).",
      }),
    declared_annual_turnover: z
      .string()
      .refine((v) => v.trim() === "" || isValidMoneyString(v, true), {
        message: "Annual turnover must be >= 0 (max 2 decimal places).",
      }),
    declared_existing_emi_total: z
      .string()
      .trim()
      .min(1, "Declared existing EMI is required (use 0.00 if none).")
      .refine((v) => isValidMoneyString(v, true), {
        message: "Existing EMI total must be >= 0 (max 2 decimal places).",
      }),
    loan_purpose: z.string().max(500, "Max 500 characters."),
  })
  .superRefine((data, ctx) => {
    const pan = data.declared_pan.trim().toUpperCase();
    const gstin = data.declared_gstin.trim().toUpperCase();
    if (pan && gstin && PAN_REGEX.test(pan) && GSTIN_REGEX.test(gstin)) {
      if (gstin.slice(2, 12) !== pan) {
        ctx.addIssue({
          code: "custom",
          path: ["declared_gstin"],
          message: "declared_gstin characters 3-12 must match declared_pan.",
        });
      }
    }
  });

export type LoanApplicationFormInputs = z.infer<typeof loanApplicationInputSchema>;

export interface LoanApplicationApiPayload {
  external_ref: string | null;
  policy_profile_key: string;
  business_name: string;
  applicant_name: string;
  declared_pan: string | null;
  declared_gstin: string | null;
  requested_amount: string;
  requested_tenure_months: number;
  requested_interest_rate_annual: string | null;
  declared_monthly_revenue: string;
  declared_annual_turnover: string | null;
  declared_existing_emi_total: string;
  loan_purpose: string | null;
}

export function defaultApplicationFormInputs(defaultProfileKey = ""): LoanApplicationFormInputs {
  return {
    external_ref: "",
    policy_profile_key: defaultProfileKey,
    business_name: "",
    applicant_name: "",
    declared_pan: "",
    declared_gstin: "",
    requested_amount: "",
    requested_tenure_months: "",
    requested_interest_rate_annual: "",
    declared_monthly_revenue: "",
    declared_annual_turnover: "",
    declared_existing_emi_total: "0.00",
    loan_purpose: "",
  };
}

export function applicationToFormInputs(app: ApplicationView): LoanApplicationFormInputs {
  return {
    external_ref: app.external_ref ?? "",
    policy_profile_key: app.policy_profile_key,
    business_name: app.business_name,
    applicant_name: app.applicant_name,
    declared_pan: app.declared_pan ?? "",
    declared_gstin: app.declared_gstin ?? "",
    requested_amount: app.requested_amount,
    requested_tenure_months: String(app.requested_tenure_months),
    requested_interest_rate_annual: ratioToPercentString(app.requested_interest_rate_annual),
    declared_monthly_revenue: app.declared_monthly_revenue,
    declared_annual_turnover: app.declared_annual_turnover ?? "",
    declared_existing_emi_total: app.declared_existing_emi_total,
    loan_purpose: app.loan_purpose ?? "",
  };
}

export function toCreateApplicationPayload(
  inputs: LoanApplicationFormInputs,
): LoanApplicationApiPayload {
  const trimOrNull = (val: string): string | null => {
    const t = val.trim();
    return t === "" ? null : t;
  };
  const upperOrNull = (val: string): string | null => {
    const t = val.trim();
    return t === "" ? null : t.toUpperCase();
  };

  return {
    external_ref: trimOrNull(inputs.external_ref),
    policy_profile_key: inputs.policy_profile_key.trim(),
    business_name: inputs.business_name.trim(),
    applicant_name: inputs.applicant_name.trim(),
    declared_pan: upperOrNull(inputs.declared_pan),
    declared_gstin: upperOrNull(inputs.declared_gstin),
    requested_amount: inputs.requested_amount.trim(),
    requested_tenure_months: Number.parseInt(inputs.requested_tenure_months.trim(), 10),
    requested_interest_rate_annual: inputs.requested_interest_rate_annual.trim()
      ? (percentToRatioString(inputs.requested_interest_rate_annual) ??
        inputs.requested_interest_rate_annual.trim())
      : null,
    declared_monthly_revenue: inputs.declared_monthly_revenue.trim(),
    declared_annual_turnover: trimOrNull(inputs.declared_annual_turnover),
    declared_existing_emi_total: inputs.declared_existing_emi_total.trim(),
    loan_purpose: trimOrNull(inputs.loan_purpose),
  };
}

/**
 * Send only modified fields on PATCH so backend audit event APPLICATION_UPDATED (D-036)
 * records an exact clean diff (or {} if no-op).
 */
export function buildApplicationPatchPayload(
  original: ApplicationView,
  inputs: LoanApplicationFormInputs,
): Partial<LoanApplicationApiPayload> {
  const prev = toCreateApplicationPayload(applicationToFormInputs(original));
  const next = toCreateApplicationPayload(inputs);
  const diff: Partial<LoanApplicationApiPayload> = {};
  const keys = Object.keys(next) as Array<keyof LoanApplicationApiPayload>;

  for (const key of keys) {
    const prevVal = prev[key];
    const nextVal = next[key];
    if (prevVal !== nextVal) {
      (diff as Record<string, unknown>)[key] = nextVal;
    }
  }
  return diff;
}

export interface PolicyRangeCheck {
  amountStatus: "empty" | "invalid" | "ok" | "out_of_range";
  tenureStatus: "empty" | "invalid" | "ok" | "out_of_range";
}

export function checkPolicyBounds(
  amountRaw: string,
  tenureRaw: string,
  policy: PolicyListItem | undefined,
): PolicyRangeCheck {
  const amt = amountRaw.trim();
  const ten = tenureRaw.trim();

  let amountStatus: PolicyRangeCheck["amountStatus"] = "empty";
  if (amt) {
    if (!isValidMoneyString(amt, false)) {
      amountStatus = "invalid";
    } else if (!policy) {
      amountStatus = "ok";
    } else {
      const inMin = compareDecimalStrings(amt, policy.ticket_size.min) >= 0;
      const inMax = compareDecimalStrings(amt, policy.ticket_size.max) <= 0;
      amountStatus = inMin && inMax ? "ok" : "out_of_range";
    }
  }

  let tenureStatus: PolicyRangeCheck["tenureStatus"] = "empty";
  if (ten) {
    if (!WHOLE_INT_RE.test(ten) || Number(ten) <= 0) {
      tenureStatus = "invalid";
    } else if (!policy) {
      tenureStatus = "ok";
    } else {
      const months = Number(ten);
      tenureStatus =
        months >= policy.tenure_months.min && months <= policy.tenure_months.max
          ? "ok"
          : "out_of_range";
    }
  }

  return { amountStatus, tenureStatus };
}
