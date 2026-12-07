"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { ApplicationForm } from "@/components/applications/application-form";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole } from "@/lib/types";

export default function NewApplicationPage() {
  return (
    <RoleGuard allowedRoles={[ReviewerRole.INTAKE, ReviewerRole.ADMIN]}>
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="border-b border-border-subtle pb-4">
          <Link
            href="/applications"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Applications
          </Link>
          <h1 className="mt-1 text-lg font-semibold tracking-tight text-ink-primary">
            New Loan Application
          </h1>
          <p className="text-sm text-ink-secondary">
            Enter what the borrower has declared. It is saved as a draft until you upload documents and submit.
          </p>
        </div>

        <ApplicationForm mode="create" />
      </div>
    </RoleGuard>
  );
}
