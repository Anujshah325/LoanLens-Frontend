"use client";

import { AdminReviewersPanel } from "@/components/admin/admin-reviewers-panel";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function AdminReviewersPage() {
  return (
    <RoleGuard allowedRoles={[ReviewerRole.ADMIN]}>
      <AdminReviewersPanel />
    </RoleGuard>
  );
}
