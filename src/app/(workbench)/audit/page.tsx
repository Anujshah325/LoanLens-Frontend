"use client";

import { MilestonePlaceholder } from "@/components/shell/milestone-placeholder";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function AuditPage() {
  return (
    <RoleGuard allowedRoles={[ReviewerRole.UNDERWRITER, ReviewerRole.ADMIN]}>
      <MilestonePlaceholder
        title="Audit Chain Verification Console"
        task="FE-11"
        description="Cryptographic SHA-256 hash-chain verifier across append-only audit_events."
      />
    </RoleGuard>
  );
}
