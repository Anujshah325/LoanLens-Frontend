"use client";

import { ApplicationsWorkqueue } from "@/components/applications/applications-workqueue";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function QueuePage() {
  return (
    <RoleGuard allowedRoles={[ReviewerRole.UNDERWRITER, ReviewerRole.ADMIN]}>
      <ApplicationsWorkqueue mode="queue" />
    </RoleGuard>
  );
}
