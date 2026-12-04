import { describe, expect, it } from "vitest";

import {
  formatBusinessDate,
  formatINR,
  formatRatioPercent,
  formatRelativeAge,
  formatUtcTimestamp,
  shortChecksum,
  shortUuid,
} from "@/lib/format";

describe("formatINR (zero float math — FR-07)", () => {
  it.each([
    ["0", "₹0.00"],
    ["0.00", "₹0.00"],
    ["-0.00", "₹0.00"],
    ["500.5", "₹500.50"],
    ["1234", "₹1,234.00"],
    ["1500000.00", "₹15,00,000.00"],
    ["312450.75", "₹3,12,450.75"],
    ["-25000.50", "-₹25,000.50"],
    ["10000000.00", "₹1,00,00,000.00"],
    ["12.345", "₹12.35"],
    ["99.999", "₹100.00"],
    // 18 digits: would overflow IEEE-754 MAX_SAFE_INTEGER (~9e15) if parsed with Number()
    ["9999999999999999.99", "₹9,99,99,99,99,99,99,999.99"],
    ["123456789012345678.00", "₹1,23,45,67,89,01,23,45,678.00"],
    [null, "—"],
    [undefined, "—"],
    ["", "—"],
    ["   ", "—"],
    ["not-a-number", "—"],
  ])("formats %s -> %s", (input, expected) => {
    expect(formatINR(input)).toBe(expected);
  });

  it("supports custom decimals and omitting currency symbol", () => {
    expect(formatINR("1500000.00", { decimals: 0, showSymbol: false })).toBe("15,00,000");
    expect(formatINR(null, { emptyText: "N/A" })).toBe("N/A");
  });
});

describe("formatRatioPercent", () => {
  it.each([
    ["0.000000", 1, "0.0%"],
    ["0.50", 1, "50.0%"],
    ["0.612000", 1, "61.2%"],
    ["0.165000", 2, "16.50%"],
    ["1.2555", 1, "125.6%"],
    ["-0.3751", 2, "-37.51%"],
    [null, 1, "—"],
    ["bad", 1, "—"],
  ])("formats ratio %s (dp=%i) -> %s", (input, dp, expected) => {
    expect(formatRatioPercent(input, dp)).toBe(expected);
  });
});

describe("identifiers & UTC dates", () => {
  it("truncates UUIDs and checksums safely", () => {
    expect(shortUuid("12345678-90ab-cdef-1234-567890abcdef")).toBe("12345678");
    expect(shortChecksum("64d8f1a2b3c4d5e6f7")).toBe("64d8f1a2b3c4");
    expect(shortUuid(null)).toBe("—");
  });

  it("formats UTC timestamps and business dates without local tz drift", () => {
    expect(formatUtcTimestamp("2026-12-03T15:45:00Z")).toBe("03 Dec 2026, 15:45 UTC");
    expect(formatBusinessDate("2026-12-03")).toBe("03 Dec 2026");
    expect(formatUtcTimestamp(null)).toBe("—");
    expect(formatBusinessDate("invalid")).toBe("—");

    const now = Date.parse("2026-12-03T12:00:00Z");
    expect(formatRelativeAge("2026-12-03T11:59:40Z", now)).toBe("just now");
    expect(formatRelativeAge("2026-12-03T11:45:00Z", now)).toBe("15m ago");
    expect(formatRelativeAge("2026-12-03T07:00:00Z", now)).toBe("5h ago");
    expect(formatRelativeAge("2026-12-01T12:00:00Z", now)).toBe("2d ago");
  });
});
