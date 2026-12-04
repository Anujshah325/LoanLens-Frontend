import { describe, expect, it } from "vitest";

import {
  getDefaultRouteForRole,
  getNavItemsForRole,
  isRouteAllowedForRole,
  sanitizeRedirectPath,
} from "@/lib/rbac";
import { ReviewerRole } from "@/lib/types";

describe("RBAC navigation and route rules", () => {
  it("routes UNDERWRITER to /queue and INTAKE/ADMIN to /applications", () => {
    expect(getDefaultRouteForRole(ReviewerRole.UNDERWRITER)).toBe("/queue");
    expect(getDefaultRouteForRole(ReviewerRole.INTAKE)).toBe("/applications");
    expect(getDefaultRouteForRole(ReviewerRole.ADMIN)).toBe("/applications");
  });

  it("filters nav items strictly by role", () => {
    const intakeHrefs = getNavItemsForRole(ReviewerRole.INTAKE).map((i) => i.href);
    expect(intakeHrefs).toEqual(["/applications", "/applications/new", "/policies"]);

    const uwHrefs = getNavItemsForRole(ReviewerRole.UNDERWRITER).map((i) => i.href);
    expect(uwHrefs).toEqual(["/queue", "/applications", "/policies", "/audit"]);

    const adminHrefs = getNavItemsForRole(ReviewerRole.ADMIN).map((i) => i.href);
    expect(adminHrefs).toContain("/admin/reviewers");
  });

  it("enforces route guards and prevents open/disallowed redirects", () => {
    expect(isRouteAllowedForRole(ReviewerRole.INTAKE, "/admin/reviewers")).toBe(false);
    expect(isRouteAllowedForRole(ReviewerRole.INTAKE, "/audit")).toBe(false);
    expect(isRouteAllowedForRole(ReviewerRole.INTAKE, "/applications/123/review")).toBe(false);
    expect(isRouteAllowedForRole(ReviewerRole.UNDERWRITER, "/applications/new")).toBe(false);
    expect(isRouteAllowedForRole(ReviewerRole.UNDERWRITER, "/applications/123/submit")).toBe(
      false,
    );

    expect(sanitizeRedirectPath("https://evil.com", ReviewerRole.ADMIN)).toBe("/applications");
    expect(sanitizeRedirectPath("//evil.com", ReviewerRole.ADMIN)).toBe("/applications");
    expect(sanitizeRedirectPath("/admin/reviewers", ReviewerRole.INTAKE)).toBe("/applications");
    expect(sanitizeRedirectPath("/applications/123/review", ReviewerRole.UNDERWRITER)).toBe(
      "/applications/123/review",
    );
  });
});
