"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, use } from "react";

import { PolicyDetailViewPanel } from "@/components/policies/policy-detail-view";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

function PolicyDetailInner({ profileKey }: { profileKey: string }) {
  const searchParams = useSearchParams();
  const version = searchParams.get("version");
  return <PolicyDetailViewPanel profileKey={profileKey} version={version} />;
}

export default function PolicyDetailPage({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = use(params);
  const decodedKey = decodeURIComponent(key);

  return (
    <RoleGuard
      allowedRoles={[ReviewerRole.ADMIN, ReviewerRole.UNDERWRITER, ReviewerRole.INTAKE]}
    >
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl py-6 text-sm text-ink-secondary">
            Loading policy profile...
          </div>
        }
      >
        <PolicyDetailInner profileKey={decodedKey} />
      </Suspense>
    </RoleGuard>
  );
}
