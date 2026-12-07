import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  ApplicationStatusBadge,
  RiskTierBadge,
  SeverityBadge,
  TextMethodBadge,
} from "@/components/ui/status-pills";
import { ApplicationStatus, Severity, TextMethod } from "@/lib/types";

describe("status and provenance pills", () => {
  it("renders accessible status, tier, severity, and vision provenance labels", () => {
    render(
      <div>
        <ApplicationStatusBadge status={ApplicationStatus.REFERRED_FOR_SANCTION} />
        <RiskTierBadge tier={4} />
        <SeverityBadge severity={Severity.CRITICAL} />
        <TextMethodBadge method={TextMethod.LLM_VISION} />
      </div>,
    );

    expect(screen.getByText("Referred for Sanction")).toBeInTheDocument();
    expect(screen.getByText("Tier 4 · Critical")).toBeInTheDocument();
    expect(screen.getByText("CRITICAL")).toBeInTheDocument();
    expect(screen.getByText("AI-transcribed image")).toBeInTheDocument();
    expect(screen.getByTitle("LLM_VISION")).toBeInTheDocument();
  });
});
