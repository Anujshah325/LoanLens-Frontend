import { describe, expect, it } from "vitest";

import { ApiError, formatApiErrorMessage, parseApiError } from "@/lib/errors";

describe("ApiError envelope parser", () => {
  it("parses standard FastAPI LoanLens error envelope", () => {
    const err = parseApiError(422, {
      error: {
        code: "ERR_TICKET_OUT_OF_RANGE",
        message: "Requested amount exceeds max limit.",
        request_id: "req-123",
        details: { field: "requested_amount", min: "200000.00", max: "5000000.00" },
      },
    });

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(422);
    expect(err.code).toBe("ERR_TICKET_OUT_OF_RANGE");
    expect(err.requestId).toBe("req-123");
    expect(err.details.field).toBe("requested_amount");
    expect(formatApiErrorMessage(err)).toBe("Requested amount exceeds max limit.");
  });

  it("handles non-envelope upstream failures gracefully", () => {
    const err = parseApiError(502, "Bad Gateway", "Upstream unavailable");
    expect(err.code).toBe("HTTP_502");
    expect(err.message).toBe("Upstream unavailable");
    expect(err.requestId).toBeNull();
  });
});
