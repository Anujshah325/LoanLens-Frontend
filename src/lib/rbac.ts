import { ReviewerRole } from "@/lib/types";

export interface NavItemConfig {
  href: string;
  label: string;
  roles: readonly ReviewerRole[];
  icon: "inbox" | "folder" | "plus" | "shield" | "file-search" | "users";
}

export const WORKBENCH_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    href: "/queue",
    label: "Review Queue",
    roles: [ReviewerRole.UNDERWRITER, ReviewerRole.ADMIN],
    icon: "inbox",
  },
  {
    href: "/applications",
    label: "Applications",
    roles: [ReviewerRole.UNDERWRITER, ReviewerRole.INTAKE, ReviewerRole.ADMIN],
    icon: "folder",
  },
  {
    href: "/applications/new",
    label: "New Application",
    roles: [ReviewerRole.INTAKE, ReviewerRole.ADMIN],
    icon: "plus",
  },
  {
    href: "/policies",
    label: "Policy Profiles",
    roles: [ReviewerRole.UNDERWRITER, ReviewerRole.INTAKE, ReviewerRole.ADMIN],
    icon: "shield",
  },
  {
    href: "/audit",
    label: "Audit Chain",
    roles: [ReviewerRole.UNDERWRITER, ReviewerRole.ADMIN],
    icon: "file-search",
  },
  {
    href: "/admin/reviewers",
    label: "Team & Keys",
    roles: [ReviewerRole.ADMIN],
    icon: "users",
  },
];

export function getDefaultRouteForRole(role: ReviewerRole): string {
  if (role === ReviewerRole.UNDERWRITER) {
    return "/queue";
  }
  return "/applications";
}

export function getNavItemsForRole(role: ReviewerRole): NavItemConfig[] {
  return WORKBENCH_NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function isRouteAllowedForRole(role: ReviewerRole, pathname: string): boolean {
  if (pathname.startsWith("/admin")) {
    return role === ReviewerRole.ADMIN;
  }
  if (pathname.startsWith("/audit")) {
    return role === ReviewerRole.UNDERWRITER || role === ReviewerRole.ADMIN;
  }
  if (pathname.startsWith("/queue")) {
    return role === ReviewerRole.UNDERWRITER || role === ReviewerRole.ADMIN;
  }
  if (pathname === "/applications/new") {
    return role === ReviewerRole.INTAKE || role === ReviewerRole.ADMIN;
  }
  if (/^\/applications\/[^/]+\/submit/.test(pathname)) {
    return role === ReviewerRole.INTAKE || role === ReviewerRole.ADMIN;
  }
  if (/^\/applications\/[^/]+\/review/.test(pathname)) {
    return role === ReviewerRole.UNDERWRITER || role === ReviewerRole.ADMIN;
  }
  return true;
}

export function sanitizeRedirectPath(rawNext: string | null | undefined, role: ReviewerRole): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//") || rawNext.startsWith("/login")) {
    return getDefaultRouteForRole(role);
  }
  return isRouteAllowedForRole(role, rawNext) ? rawNext : getDefaultRouteForRole(role);
}
