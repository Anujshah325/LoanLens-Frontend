"use client";

import { ArrowLeft, Check, Copy, FileWarning, Scale, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RiskTierBadge, SeverityBadge } from "@/components/ui/status-pills";
import { ApiError } from "@/lib/errors";
import { formatINR, formatRatioPercent, formatUtcTimestamp, shortChecksum } from "@/lib/format";
import {
  describePolicyCondition,
  formatDocTypeLabel,
  formatPolicyParamValue,
} from "@/lib/policy-utils";
import { usePolicyDetail } from "@/lib/queries";
import type { Severity } from "@/lib/types";

function ParamTableCard({
  title,
  entries,
}: {
  title: string;
  entries: Array<[string, string | number | boolean]>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="divide-y divide-border-subtle">
          {entries.map(([key, val]) => (
            <div
              key={key}
              className="flex items-center justify-between gap-4 px-5 py-2.5 text-xs"
            >
              <span className="font-mono text-ink-secondary">{key}</span>
              <span className="font-mono font-semibold tabular-nums text-ink-primary">
                {formatPolicyParamValue(key, val)}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function PolicyDetailViewPanel({
  profileKey,
  version,
}: {
  profileKey: string;
  version?: string | null;
}) {
  const { data, isLoading, error } = usePolicyDetail(profileKey, version);
  const [copiedHash, setCopiedHash] = useState(false);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="h-24 animate-pulse rounded-lg border border-border-subtle bg-surface" />
        <div className="h-64 animate-pulse rounded-lg border border-border-subtle bg-surface" />
      </div>
    );
  }

  if (error) {
    const isNotFound = error instanceof ApiError && (error.status === 404 || error.code === "ERR_NOT_FOUND");
    return (
      <div className="mx-auto max-w-xl py-10">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <FileWarning className="h-8 w-8 text-amber-600" aria-hidden="true" />
            <h1 className="text-base font-semibold text-ink-primary">
              {isNotFound ? "Policy Profile Not Found" : "Failed to Load Policy Profile"}
            </h1>
            <p className="text-sm text-ink-secondary">
              {isNotFound
                ? `No policy snapshot matched key "${profileKey}"${version ? ` version ${version}` : ""}.`
                : error.message}
            </p>
            <Link href="/policies">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Policy Profiles
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { content } = data;
  const overrides = Object.entries(content.severity_overrides ?? {});
  const aiFindings = Object.entries(content.ai_findings ?? {});
  const slaEntries = Object.entries(content.review?.sla_hours_by_tier ?? {});

  async function handleCopyHash() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.content_hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Clipboard unavailable in test/restricted context
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-4">
        <div className="space-y-1">
          <Link
            href="/policies"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All Policy Profiles
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
              {content.name}
            </h1>
            <span
              className={
                data.is_active
                  ? "inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
                  : "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900"
              }
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {data.is_active ? `Active · v${data.version}` : `Historic Snapshot · v${data.version}`}
            </span>
          </div>
          {content.description ? (
            <p className="text-sm text-ink-secondary">{content.description}</p>
          ) : null}
        </div>

        <div className="flex flex-col items-end gap-1 text-right">
          <button
            type="button"
            onClick={handleCopyHash}
            title="Copy full SHA-256 content hash"
            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1 font-mono text-xs text-ink-primary hover:bg-muted-well"
          >
            <span>sha256:{shortChecksum(data.content_hash)}</span>
            {copiedHash ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            )}
          </button>
          <span className="font-mono text-[11px] text-ink-muted">
            Loaded {formatUtcTimestamp(data.loaded_at)}
          </span>
        </div>
      </div>

      {/* Product Bounds + Required Docs */}
      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Product Eligibility Bounds</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-ink-secondary">Profile Key</p>
              <p className="mt-0.5 font-mono font-medium text-ink-primary">{data.profile_key}</p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Default Annual Rate</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink-primary">
                {formatRatioPercent(content.default_interest_rate_annual, 2)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Ticket Size (INR)</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink-primary">
                {formatINR(content.ticket_size.min)} – {formatINR(content.ticket_size.max)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-secondary">Tenure Range</p>
              <p className="mt-0.5 font-mono font-semibold tabular-nums text-ink-primary">
                {content.tenure_months.min} – {content.tenure_months.max} months
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Required Documents & Missing Severity</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-border-subtle">
              {content.required_documents.map((doc) => (
                <div
                  key={doc.type}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-ink-primary">{formatDocTypeLabel(doc.type)}</p>
                    <p className="font-mono text-[11px] text-ink-muted">{doc.type}</p>
                  </div>
                  <SeverityBadge severity={doc.severity_if_missing} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Limits, Tolerances, Metrics & Extraction */}
      <div className="grid gap-5 md:grid-cols-2">
        <ParamTableCard title="Policy Limits" entries={Object.entries(content.limits ?? {})} />
        <ParamTableCard
          title="Reconciliation Tolerances"
          entries={Object.entries(content.tolerances ?? {})}
        />
        <ParamTableCard title="Metrics Parameters" entries={Object.entries(content.metrics ?? {})} />
        <ParamTableCard
          title="Extraction Thresholds & Governance"
          entries={[
            ...Object.entries(content.extraction ?? {}),
            [
              "comments_required_from_tier",
              `Tier ${content.review?.comments_required_from_tier ?? 3}+`,
            ],
            ...slaEntries.map(([tier, hrs]): [string, string] => [
              `sla_tier_${tier}`,
              `${hrs} hours`,
            ]),
          ]}
        />
      </div>

      {/* Declarative Tier Rules */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>Declarative Tier Escalation Rules ({content.tier_rules.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {content.tier_rules.length === 0 ? (
            <p className="p-5 text-sm text-ink-muted">No custom tier rules configured.</p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {content.tier_rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-ink-primary">
                        {rule.id}
                      </span>
                      {rule.description ? (
                        <span className="text-xs text-ink-secondary">— {rule.description}</span>
                      ) : null}
                    </div>
                    <p className="rounded bg-muted-well px-2 py-1 font-mono text-xs text-ink-primary">
                      WHEN {describePolicyCondition(rule.when)}
                    </p>
                  </div>
                  <RiskTierBadge tier={rule.tier_floor} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Severity Overrides & AI Findings Mapping */}
      {overrides.length > 0 || aiFindings.length > 0 ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Severity Overrides</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {overrides.length === 0 ? (
                <p className="p-5 text-xs text-ink-muted">None — catalogue defaults apply.</p>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {overrides.map(([code, sev]) => (
                    <div
                      key={code}
                      className="flex items-center justify-between px-5 py-2.5 text-xs"
                    >
                      <span className="font-mono text-ink-primary">{code}</span>
                      <SeverityBadge severity={sev as Severity} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>AI Qualitative Finding Severities</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {aiFindings.length === 0 ? (
                <p className="p-5 text-xs text-ink-muted">No AI finding overrides configured.</p>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {aiFindings.map(([code, sev]) => (
                    <div
                      key={code}
                      className="flex items-center justify-between px-5 py-2.5 text-xs"
                    >
                      <span className="font-mono text-ink-primary">{code}</span>
                      <SeverityBadge severity={sev as Severity} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
