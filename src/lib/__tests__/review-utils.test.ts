import { describe, expect, it } from "vitest";

import {
  buildMonthlyCashflowSeries,
  compareMetricStrings,
  computeMoneyDelta,
  countFindingsBySeverity,
  countVisionPages,
  formatFindingValue,
  hasSystemDegradation,
  parsePaiseBigInt,
  readMetricValue,
  sortFindingsBySeverity,
  splitHighlightedQuote,
} from "@/lib/review-utils";
import {
  DocumentType,
  ExtractionStatus,
  FindingCategory,
  FindingSource,
  MetricUnit,
  Severity,
  TextMethod,
  type FindingView,
  type ManifestView,
  type MetricView,
} from "@/lib/types";

describe("review-utils (FR-07 BigInt & metric helpers)", () => {
  it("parses large INR strings into exact BigInt paise without IEEE-754 drift", () => {
    const huge = parsePaiseBigInt("9007199254740993.25");
    expect(huge).toBe(BigInt("900719925474099325"));

    expect(parsePaiseBigInt("-12500.5")).toBe(BigInt("-1250050"));
    expect(parsePaiseBigInt("0.00")).toBe(BigInt(0));
    expect(parsePaiseBigInt(null)).toBeNull();
    expect(parsePaiseBigInt("invalid")).toBeNull();
  });

  it("computes money variance accurately in BigInt paise", () => {
    const neg = computeMoneyDelta("800000.00", "500000.00");
    expect(neg).not.toBeNull();
    expect(neg?.direction).toBe("below");

    const pos = computeMoneyDelta("500000.00", "560000.00");
    expect(pos?.direction).toBe("above");

    const flat = computeMoneyDelta("500000.00", "500000.00");
    expect(flat?.direction).toBe("equal");
  });

  it("reads metrics and compares decimal strings accurately", () => {
    const keyMetrics = {
      foir_ratio: "0.612",
      bounce_count: 2,
      empty_metric: null,
    };

    expect(readMetricValue(keyMetrics, "foir_ratio")).toBe("0.612");
    expect(readMetricValue(keyMetrics, "bounce_count")).toBe("2");
    expect(readMetricValue(keyMetrics, "empty_metric")).toBeNull();
    expect(readMetricValue(keyMetrics, "missing")).toBeNull();

    expect(compareMetricStrings("0.612", "0.500")).toBeGreaterThan(0);
    expect(compareMetricStrings("0.42", "0.500")).toBeLessThan(0);
    expect(compareMetricStrings("0.50", "0.5000")).toBe(0);
  });

  it("builds sorted monthly cashflow points and returns empty array when no series exist", () => {
    expect(buildMonthlyCashflowSeries([])).toEqual([]);

    const metrics: MetricView[] = [
      {
        metric_key: "monthly_operating_credits",
        value: "420000.00",
        unit: MetricUnit.INR,
        period: "2026-08",
        details: {},
      },
      {
        metric_key: "monthly_operating_credits",
        value: "510000.00",
        unit: MetricUnit.INR,
        period: "2026-07",
        details: {},
      },
      {
        metric_key: "monthly_cash_deposits",
        value: "25000.00",
        unit: MetricUnit.INR,
        period: "2026-07",
        details: {},
      },
      {
        metric_key: "monthly_unclassified_credits",
        value: "15000.00",
        unit: MetricUnit.INR,
        period: "2026-08",
        details: {},
      },
    ];

    const series = buildMonthlyCashflowSeries(metrics);
    expect(series).toHaveLength(2);
    expect(series[0]?.period).toBe("2026-07");
    expect(series[0]?.operatingRaw).toBe("510000.00");
    expect(series[0]?.cashDepositsRaw).toBe("25000.00");
    expect(series[1]?.period).toBe("2026-08");
    expect(series[1]?.unclassifiedRaw).toBe("15000.00");
  });

  it("counts LLM_VISION / MIXED pages and detects FND_SYS_* system degradation", () => {
    const docs = [
      {
        document_id: "doc-1",
        doc_type: DocumentType.BANK_STATEMENT,
        page_start: 1,
        page_end: 10,
        confidence: "0.96",
        extraction_status: ExtractionStatus.EXTRACTED,
        text_method: TextMethod.PDF_TEXT,
      },
      {
        document_id: "doc-2",
        doc_type: DocumentType.GST_RETURN,
        page_start: 11,
        page_end: 13,
        confidence: "0.84",
        extraction_status: ExtractionStatus.PARTIAL,
        text_method: TextMethod.LLM_VISION,
      },
    ];
    const manifest: ManifestView = {
      entries: docs,
      documents: docs,
      unknown_page_numbers: [],
      image_only_page_numbers: [11, 12, 13],
      missing_required_documents: [],
      duplicate_files: [],
    };
    expect(countVisionPages(manifest)).toBe(3);

    const probeFinding: FindingView = {
      id: "f1",
      analysis_run_id: "run-1",
      code: "FND_SYS_CLASSIFIER_DEGRADED",
      source: FindingSource.SYSTEM,
      category: FindingCategory.SYSTEM,
      severity: Severity.HIGH,
      title: "Classifier Degraded",
      description: "Classifier batch failed",
      citations: [],
      values: {},
      policy_rule_id: null,
      confidence: null,
      created_at: "2026-12-02T10:00:00Z",
    };
    expect(hasSystemDegradation([probeFinding])).toBe(true);
    expect(
      hasSystemDegradation([
        {
          ...probeFinding,
          code: "FND_BANK_BOUNCE",
          source: FindingSource.RULE,
          category: FindingCategory.BANKING_BEHAVIOUR,
        },
      ]),
    ).toBe(false);
  });

  it("sorts findings CRITICAL->LOW, counts severities, formats finding values, and splits highlighted quotes safely", () => {
    const base: FindingView = {
      id: "f-low",
      analysis_run_id: "run-1",
      code: "FND_LOW",
      source: FindingSource.RULE,
      category: FindingCategory.BANKING_BEHAVIOUR,
      severity: Severity.LOW,
      title: "Low",
      description: "Low desc",
      citations: [],
      values: {},
      policy_rule_id: null,
      confidence: null,
      created_at: "2026-12-02T10:00:00Z",
    };
    const crit: FindingView = { ...base, id: "f-crit", code: "FND_CRIT", severity: Severity.CRITICAL };
    const high: FindingView = { ...base, id: "f-high", code: "FND_HIGH", severity: Severity.HIGH };
    const med: FindingView = { ...base, id: "f-med", code: "FND_MED", severity: Severity.MEDIUM };

    const sorted = sortFindingsBySeverity([base, med, crit, high]);
    expect(sorted.map((f) => f.severity)).toEqual([
      Severity.CRITICAL,
      Severity.HIGH,
      Severity.MEDIUM,
      Severity.LOW,
    ]);
    expect(countFindingsBySeverity([base, med, crit, high, { ...high, id: "f-high-2" }])).toEqual({
      CRITICAL: 1,
      HIGH: 2,
      MEDIUM: 1,
      LOW: 1,
    });

    expect(formatFindingValue("declared", "500000.00")).toBe("₹5,00,000.00");
    expect(formatFindingValue("foir_ratio", "0.612")).toBe("61.2%");
    expect(formatFindingValue("difference_pct", "-37.5%")).toBe("-37.5%");
    expect(formatFindingValue("bounce_count", "3")).toBe("3");

    const segments = splitHighlightedQuote(
      "Prefix <script>alert(1)</script> EMIs debited monthly.",
      "<script>alert(1)</script>",
    );
    expect(segments).toEqual([
      { text: "Prefix ", highlighted: false },
      { text: "<script>alert(1)</script>", highlighted: true },
      { text: " EMIs debited monthly.", highlighted: false },
    ]);
  });
});
