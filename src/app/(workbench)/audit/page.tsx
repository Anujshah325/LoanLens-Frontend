"use client";

import { Suspense } from "react";

import { GlobalAuditConsole } from "@/components/audit/global-audit-console";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function AuditPage() {
  return (
    <RoleGuard allowedRoles={[ReviewerRole.UNDERWRITER, ReviewerRole.ADMIN]}>
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl space-y-4">
            <div className="h-14 animate-pulse rounded-lg border border-border-subtle bg-surface" />
            <div className="h-48 animate-pulse rounded-lg border border-border-subtle bg-surface" />
          </div>
        }
      >
        <GlobalAuditConsole />
      </Suspense>
    </RoleGuard>
  );
}
