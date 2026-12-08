import { describe, expect, it } from "vitest";

import {
  applicationToFormInputs,
  buildApplicationPatchPayload,
  checkPolicyBounds,
  loanApplicationFormSchema,
  loanApplicationInputSchema,
  MAX_TENURE_MONTHS,
  percentToRatioString,
  ratioToPercentString,
  toCreateApplicationPayload,
} from "@/lib/schemas";
import { ApplicationStatus, DocumentType, type ApplicationView, type PolicyListItem } from "@/lib/types";

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    external_ref: "LOS-2026-000123",
    policy_profile_key: "working_capital_small",
    business_name: "Shree Ganesh Traders",
    applicant_name: "Rohan Sharma",
    declared_pan: "abcde1234f",
    declared_gstin: "27abcde1234f1z5",
    requested_amount: "1500000.00",
    requested_tenure_months: 24,
    requested_interest_rate_annual: "0.165000",
    declared_monthly_revenue: "500000.00",
    declared_annual_turnover: "",
    declared_existing_emi_total: "25000.00",
    loan_purpose: "Working capital",
    ...overrides,
  };
}

describe("interest rate percent <-> ratio strings", () => {
  it("moves the decimal point without float maths", () => {
    expect(percentToRatioString("16.5")).toBe("0.165000");
    expect(percentToRatioString("0.0001")).toBe("0.000001");
    expect(percentToRatioString("9")).toBe("0.090000");
    expect(percentToRatioString("12.34567")).toBeNull();
    expect(percentToRatioString("abc")).toBeNull();
    expect(ratioToPercentString("0.165000")).toBe("16.5");
    expect(ratioToPercentString("0.090000")).toBe("9");
    expect(ratioToPercentString("0.001")).toBe("0.1");
    expect(ratioToPercentString(null)).toBe("");
  });

  it("form accepts a percentage and sends the API a ratio", () => {
    const inputs = {
      ...validPayload({ declared_annual_turnover: "", requested_tenure_months: "24" }),
      requested_interest_rate_annual: "16.5",
    };
    const parsed = loanApplicationInputSchema.parse(inputs);
    expect(toCreateApplicationPayload(parsed).requested_interest_rate_annual).toBe("0.165000");
    const rate = (v: string) =>
      loanApplicationInputSchema.safeParse({ ...inputs, requested_interest_rate_annual: v })
        .success;
    expect(rate("")).toBe(true);
    expect(rate("0.5")).toBe(true);
    expect(rate("0")).toBe(false);
    expect(rate("100")).toBe(false);
    expect(rate("-5")).toBe(false);
    expect(rate("12.34567")).toBe(false);
  });
});

describe("loanApplicationFormSchema", () => {
  it("caps tenure at the API's sanity bound (600 months)", () => {
    const at = validPayload({ requested_tenure_months: MAX_TENURE_MONTHS });
    const over = validPayload({ requested_tenure_months: MAX_TENURE_MONTHS + 1 });
    expect(loanApplicationFormSchema.safeParse(at).success).toBe(true);
    expect(loanApplicationFormSchema.safeParse(over).success).toBe(false);
  });

  it("normalizes uppercase PAN/GSTIN and converts empty optional strings to null", () => {
    const parsed = loanApplicationFormSchema.parse(validPayload());
    expect(parsed.declared_pan).toBe("ABCDE1234F");
    expect(parsed.declared_gstin).toBe("27ABCDE1234F1Z5");
    expect(parsed.declared_annual_turnover).toBeNull();
  });

  it("rejects mismatched PAN and GSTIN with path bound to declared_gstin", () => {
    const res = loanApplicationFormSchema.safeParse(
      validPayload({ declared_gstin: "27ZZZZZ1234F1Z5" }),
    );
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0]?.path).toEqual(["declared_gstin"]);
    }
  });

  it("rejects invalid requested_amount, negative EMI, and out-of-range interest rate", () => {
    expect(
      loanApplicationFormSchema.safeParse(validPayload({ requested_amount: "0" })).success,
    ).toBe(false);
    expect(
      loanApplicationFormSchema.safeParse(validPayload({ declared_existing_emi_total: "-10" }))
        .success,
    ).toBe(false);
    expect(
      loanApplicationFormSchema.safeParse(validPayload({ requested_interest_rate_annual: "1.0" }))
        .success,
    ).toBe(false);
  });

  it("checks policy bounds using string decimals and emits minimal PATCH diffs", () => {
    const policy: PolicyListItem = {
      profile_key: "working_capital_small",
      version: "1.0.0",
      name: "WC",
      ticket_size: { min: "200000.00", max: "5000000.00" },
      tenure_months: { min: 6, max: 36 },
      required_documents: [DocumentType.BANK_STATEMENT],
    };

    expect(checkPolicyBounds("200000.00", "6", policy)).toEqual({
      amountStatus: "ok",
      tenureStatus: "ok",
    });
    expect(checkPolicyBounds("199999.99", "37", policy)).toEqual({
      amountStatus: "out_of_range",
      tenureStatus: "out_of_range",
    });

    const app: ApplicationView = {
      id: "app-1",
      external_ref: "LOS-1",
      policy_profile_key: "working_capital_small",
      status: ApplicationStatus.DRAFT,
      business_name: "Sharma Works",
      applicant_name: "Rohan",
      declared_pan: "ABCDE1234F",
      declared_gstin: "27ABCDE1234F1Z5",
      requested_amount: "500000.00",
      requested_tenure_months: 12,
      requested_interest_rate_annual: null,
      declared_monthly_revenue: "300000.00",
      declared_annual_turnover: null,
      declared_existing_emi_total: "0.00",
      loan_purpose: null,
      created_by: "u-1",
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
      submitted_at: null,
      decided_at: null,
      latest_submission: null,
      current_analysis_run: null,
      decision: null,
    };

    const inputs = applicationToFormInputs(app);
    expect(buildApplicationPatchPayload(app, inputs)).toEqual({});
    expect(
      buildApplicationPatchPayload(app, { ...inputs, requested_amount: "750000.00" }),
    ).toEqual({ requested_amount: "750000.00" });
  });
});
