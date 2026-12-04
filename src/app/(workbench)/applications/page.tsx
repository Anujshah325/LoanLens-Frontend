"use client";

import { ApplicationsWorkqueue } from "@/components/applications/applications-workqueue";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function ApplicationsPage() {
  return (
    <RoleGuard
      allowedRoles={[ReviewerRole.ADMIN, ReviewerRole.UNDERWRITER, ReviewerRole.INTAKE]}
    >
      <ApplicationsWorkqueue mode="directory" />
    </RoleGuard>
  );
}
