"use client";

import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useSession } from "@/lib/queries";
import { getDefaultRouteForRole } from "@/lib/rbac";
import type { ReviewerRole } from "@/lib/types";

export interface RoleGuardProps {
  allowedRoles: readonly ReviewerRole[];
  children: ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const { data: session } = useSession();
  const role = session?.reviewer?.role;

  if (!role) {
    return null;
  }

  if (!allowedRoles.includes(role)) {
    const homeHref = getDefaultRouteForRole(role);
    return (
      <div className="mx-auto max-w-lg py-12">
        <Card className="border-amber-200 bg-amber-50/40">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-200 bg-amber-100 text-amber-800">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink-primary">Access Restricted</h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Your role (<span className="font-mono font-medium">{role}</span>) is not permitted
                to view this workspace. Required role:{" "}
                <span className="font-mono font-medium">{allowedRoles.join(" or ")}</span>.
              </p>
            </div>
            <Link href={homeHref}>
              <Button variant="outline" size="sm">
                Return to Permitted Workspace
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
