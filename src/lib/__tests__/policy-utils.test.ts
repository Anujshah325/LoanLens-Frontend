import { describe, expect, it } from "vitest";

import {
  describePolicyCondition,
  formatDocTypeLabel,
  formatPolicyParamValue,
} from "@/lib/policy-utils";

describe("policy-utils", () => {
  it("translates declarative rules including recursive all/any conditions safely", () => {
    expect(
      describePolicyCondition({ metric: "foir_ratio", op: "gt", value: "0.70" }),
    ).toBe("foir_ratio > 0.70");

    expect(describePolicyCondition({ finding_category: "IDENTITY" })).toBe(
      "Any IDENTITY finding",
    );

    expect(
      describePolicyCondition({
        all: [
          { metric: "bureau_max_dpd_12m", op: "gte", value: "30" },
          { metric: "window_months", op: "lt", value: "12" },
        ],
      }),
    ).toBe("(bureau_max_dpd_12m ≥ 30 AND window_months < 12)");
  });

  it("formats policy limit ratios, INR tolerances, percentages, and booleans accurately", () => {
    expect(formatPolicyParamValue("foir_max", "0.50")).toBe("50.0%");
    expect(formatPolicyParamValue("emi_abs", "2000.00")).toBe("₹2,000.00");
    expect(formatPolicyParamValue("declared_revenue_pct", "15")).toBe("15%");
    expect(formatPolicyParamValue("count_cash_deposits_as_revenue", false)).toBe(
      "No (Conservative)",
    );
    expect(formatDocTypeLabel("BANK_STATEMENT")).toBe("Bank Statement");
  });
});
