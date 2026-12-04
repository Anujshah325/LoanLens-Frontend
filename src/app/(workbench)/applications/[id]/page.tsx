"use client";

import { use } from "react";

import { ApplicationDetailView } from "@/components/applications/application-detail-view";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function ApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <RoleGuard
      allowedRoles={[ReviewerRole.ADMIN, ReviewerRole.UNDERWRITER, ReviewerRole.INTAKE]}
    >
      <ApplicationDetailView applicationId={id} />
    </RoleGuard>
  );
}
