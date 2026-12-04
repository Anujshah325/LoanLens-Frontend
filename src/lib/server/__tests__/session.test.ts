// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { sealSession, unsealSession } from "@/lib/server/session";
import { ReviewerRole, type ReviewerView } from "@/lib/types";

const SAMPLE_REVIEWER: ReviewerView = {
  id: "11111111-2222-3333-4444-555555555555",
  display_name: "Asha Kulkarni",
  email: "asha@lender.test",
  role: ReviewerRole.UNDERWRITER,
  is_active: true,
  created_at: "2026-12-01T10:00:00Z",
  last_used_at: null,
  deactivated_at: null,
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sealSession / unsealSession", () => {
  it("encrypts and decrypts reviewer session payload without exposing plaintext", () => {
    vi.stubEnv("SESSION_SECRET", "unit-test-secret-with-more-than-32-characters");
    const token = sealSession({ apiKey: "ll_test_key_123", reviewer: SAMPLE_REVIEWER });

    expect(token).not.toContain("ll_test_key_123");
    expect(token.split(".")).toHaveLength(3);

    const parsed = unsealSession(token);
    expect(parsed).not.toBeNull();
    expect(parsed?.apiKey).toBe("ll_test_key_123");
    expect(parsed?.reviewer.id).toBe(SAMPLE_REVIEWER.id);
    expect(parsed?.reviewer.role).toBe(ReviewerRole.UNDERWRITER);
  });

  it("rejects tampered, malformed, empty, and expired tokens", () => {
    vi.stubEnv("SESSION_SECRET", "unit-test-secret-with-more-than-32-characters");
    const token = sealSession({ apiKey: "ll_test_key_123", reviewer: SAMPLE_REVIEWER });
    const parts = token.split(".");
    const tampered = `${parts[0]}.${parts[1]}.AAAA${parts[2]?.slice(4)}`;

    expect(unsealSession(tampered)).toBeNull();
    expect(unsealSession("not-a-valid-token")).toBeNull();
    expect(unsealSession(null)).toBeNull();

    // Simulate expired token
    const pastNow = Date.now() - 60_000;
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(pastNow);
    const oldToken = sealSession({ apiKey: "ll_expired", reviewer: SAMPLE_REVIEWER });
    nowSpy.mockRestore();
    // Force past expiration directly with small clock mock
    const futureSpy = vi.spyOn(Date, "now").mockReturnValue(pastNow + 24 * 60 * 60 * 1000);
    expect(unsealSession(oldToken)).toBeNull();
    futureSpy.mockRestore();
  });

  it("requires 32+ char SESSION_SECRET in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "too-short");
    expect(() => sealSession({ apiKey: "ll_test", reviewer: SAMPLE_REVIEWER })).toThrow(
      /SESSION_SECRET/,
    );
  });
});
