"use client";

import { Suspense, use } from "react";

import { CockpitShell } from "@/components/review/cockpit-shell";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function ApplicationReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  return (
    <RoleGuard allowedRoles={[ReviewerRole.UNDERWRITER, ReviewerRole.ADMIN]}>
      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-14 animate-pulse rounded-lg border border-border-subtle bg-surface" />
            <div className="h-96 animate-pulse rounded-lg border border-border-subtle bg-surface" />
          </div>
        }
      >
        <CockpitShell applicationId={id} />
      </Suspense>
    </RoleGuard>
  );
}
