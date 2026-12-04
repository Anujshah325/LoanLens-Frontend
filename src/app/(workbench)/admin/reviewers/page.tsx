"use client";

import { MilestonePlaceholder } from "@/components/shell/milestone-placeholder";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function AdminReviewersPage() {
  return (
    <RoleGuard allowedRoles={[ReviewerRole.ADMIN]}>
      <MilestonePlaceholder
        title="Team & API Key Management"
        task="FE-12"
        description="Provision lender reviewers, rotate keys (shown once), and deactivate accounts."
      />
    </RoleGuard>
  );
}
