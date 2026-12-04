"use client";

import { ArrowLeft, ArrowRight, Lock, Pencil, RotateCcw, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ApplicationForm } from "@/components/applications/application-form";
import { PipelineStepperAndSubmissions } from "@/components/applications/pipeline-stepper";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApplicationStatusBadge, RiskTierBadge } from "@/components/ui/status-pills";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { formatINR, formatRatioPercent, formatUtcTimestamp } from "@/lib/format";
import { useApplication, useRetryApplication, useSession, useSubmissions } from "@/lib/queries";
import { ApplicationStatus, ReviewerRole } from "@/lib/types";

export function ApplicationDetailView({ applicationId }: { applicationId: string }) {
  const { data: session } = useSession();
  const { data: app, isLoading, error } = useApplication(applicationId);
  const { data: submissions = [], isLoading: submissionsLoading } = useSubmissions(
    applicationId,
    Boolean(app),
  );
  const retryMutation = useRetryApplication();
  const [editing, setEditing] = useState(false);

  const role = session?.reviewer?.role;
  const canMutate = role === ReviewerRole.INTAKE || role === ReviewerRole.ADMIN;
  const canReview = role === ReviewerRole.UNDERWRITER || role === ReviewerRole.ADMIN;

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="h-24 animate-pulse rounded-lg border border-border-subtle bg-surface" />
        <div className="h-48 animate-pulse rounded-lg border border-border-subtle bg-surface" />
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Card>
          <CardContent className="space-y-3 py-8 text-center">
            <h1 className="text-base font-semibold text-ink-primary">Application Not Available</h1>
            <p className="text-sm text-ink-secondary">
              {error instanceof ApiError
                ? formatApiErrorMessage(error)
                : "Application could not be loaded."}
            </p>
            <Link href="/applications">
              <Button size="sm" variant="outline">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Applications
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isDraft = app.status === ApplicationStatus.DRAFT;
  const isTerminal =
    app.status === ApplicationStatus.REFERRED_FOR_SANCTION ||
    app.status === ApplicationStatus.REJECTED;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="space-y-1">
          <Link
            href="/applications"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Applications
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
              {app.business_name}
            </h1>
            <ApplicationStatusBadge status={app.status} />
            <RiskTierBadge tier={app.current_analysis_run?.risk_tier} />
          </div>
          <p className="font-mono text-xs text-ink-muted">
            {app.external_ref ?? app.id} · Policy {app.policy_profile_key} · Created{" "}
            {formatUtcTimestamp(app.created_at)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canMutate && isDraft && !editing ? (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit Draft</span>
            </Button>
          ) : null}
          {canMutate && !isTerminal ? (
            <Link href={`/applications/${app.id}/submit`}>
              <Button size="sm" variant="outline">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Documents & Upload</span>
              </Button>
            </Link>
          ) : null}
          {canMutate && app.status === ApplicationStatus.FAILED ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void retryMutation.mutateAsync(app.id)}
              disabled={retryMutation.isPending}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{retryMutation.isPending ? "Retrying..." : "Retry Analysis"}</span>
            </Button>
          ) : null}
          {canReview && (app.status === ApplicationStatus.IN_REVIEW || isTerminal) ? (
            <Link href={`/applications/${app.id}/review`}>
              <Button size="sm">
                <span>Open Review Cockpit</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {!isDraft ? (
        <div className="flex items-center gap-2 rounded-md border border-border-subtle bg-muted-well px-3.5 py-2 text-xs text-ink-secondary">
          <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
          <span>
            Declared figures are frozen outside DRAFT status so reconciliation metrics remain
            reproducible ({app.status}).
          </span>
        </div>
      ) : null}

      {editing && isDraft ? (
        <ApplicationForm
          mode="edit"
          initialApplication={app}
          onSaved={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Declared Figures</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-ink-secondary">Applicant</p>
              <p className="mt-0.5 font-medium text-ink-primary">{app.applicant_name}</p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Requested Amount & Tenure</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink-primary">
                {formatINR(app.requested_amount)} · {app.requested_tenure_months}m
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Declared Interest Rate</p>
              <p className="mt-0.5 font-mono tabular-nums text-ink-primary">
                {formatRatioPercent(app.requested_interest_rate_annual, 2)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Declared Monthly Revenue</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink-primary">
                {formatINR(app.declared_monthly_revenue)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Declared Annual Turnover</p>
              <p className="mt-0.5 font-mono tabular-nums text-ink-primary">
                {formatINR(app.declared_annual_turnover)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Declared Existing EMIs</p>
              <p className="mt-0.5 font-mono tabular-nums text-ink-primary">
                {formatINR(app.declared_existing_emi_total)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">PAN / GSTIN</p>
              <p className="mt-0.5 font-mono text-xs text-ink-primary">
                {app.declared_pan ?? "—"} / {app.declared_gstin ?? "—"}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-ink-secondary">Loan Purpose</p>
              <p className="mt-0.5 text-ink-primary">{app.loan_purpose ?? "—"}</p>
            </div>
          </CardContent>
        </Card>
      )}

      <PipelineStepperAndSubmissions
        application={app}
        submissions={submissions}
        isLoading={submissionsLoading}
      />
    </div>
  );
}
