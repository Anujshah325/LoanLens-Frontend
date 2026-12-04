"use client";

import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { PolicyGuardrailSummary } from "@/components/policies/policy-guardrail-summary";
import { RoleGuard } from "@/components/shell/role-guard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePolicies } from "@/lib/queries";
import { ReviewerRole } from "@/lib/types";

function PoliciesIndexContent() {
  const { data, isLoading, error } = usePolicies();
  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink-primary">
            Policy Profiles
          </h1>
          <p className="text-sm text-ink-secondary">
            Versioned credit rules, document requirements, limits, and tier escalations synced from YAML.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1 text-xs font-medium text-ink-secondary">
          <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          Read-only Policy Registry
        </span>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-48 animate-pulse rounded-lg border border-border-subtle bg-surface" />
          <div className="h-48 animate-pulse rounded-lg border border-border-subtle bg-surface" />
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-6 text-sm text-red-700">{error.message}</CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-ink-secondary">
            No active policy profiles found.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {items.map((policy) => (
            <div key={policy.profile_key} className="flex flex-col">
              <PolicyGuardrailSummary policy={policy} className="flex-1" />
              <div className="-mt-1 flex justify-end rounded-b-lg border border-t-0 border-border-subtle bg-canvas px-5 py-2.5">
                <Link href={`/policies/${encodeURIComponent(policy.profile_key)}`}>
                  <Button variant="outline" size="sm">
                    <span>Inspect Rules</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PoliciesPage() {
  return (
    <RoleGuard
      allowedRoles={[ReviewerRole.ADMIN, ReviewerRole.UNDERWRITER, ReviewerRole.INTAKE]}
    >
      <PoliciesIndexContent />
    </RoleGuard>
  );
}
