"use client";

import { use } from "react";

import { RoleGuard } from "@/components/shell/role-guard";
import { SubmissionStudio } from "@/components/submissions/submission-studio";
import { ReviewerRole } from "@/lib/types";

export default function ApplicationSubmitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return (
    <RoleGuard allowedRoles={[ReviewerRole.INTAKE, ReviewerRole.ADMIN]}>
      <SubmissionStudio applicationId={id} />
    </RoleGuard>
  );
}
