"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { AuditTimeline } from "@/components/audit/audit-timeline";
import { ChainVerifierCard } from "@/components/audit/chain-verifier-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { useApplicationAudit, useApplicationAuditVerify } from "@/lib/queries";
import type { AuditChainVerifyResponse } from "@/lib/types";

export interface ApplicationAuditPanelProps {
  applicationId: string;
  showGlobalLogLink?: boolean;
}

export function ApplicationAuditPanel({
  applicationId,
  showGlobalLogLink = true,
}: ApplicationAuditPanelProps) {
  const auditQuery = useApplicationAudit(applicationId);
  const verifyMutation = useApplicationAuditVerify(applicationId);

  // Retained across subsequent rate-limited (429) verification attempts (F10 §6)
  const [lastVerifyResult, setLastVerifyResult] = useState<AuditChainVerifyResponse | null>(null);
  const [verifyError, setVerifyError] = useState<ApiError | Error | null>(null);

  async function handleVerify() {
    setVerifyError(null);
    try {
      const res = await verifyMutation.mutateAsync();
      setLastVerifyResult({
        chain_intact: res.chain_intact,
        events_checked: res.events_checked,
        first_broken_seq: res.first_broken_seq,
        problems: res.problems,
      });
    } catch (err) {
      setVerifyError(err instanceof Error ? err : new Error("Audit verification failed."));
    }
  }

  return (
    <div className="space-y-4">
      {showGlobalLogLink ? (
        <div className="flex justify-end">
          <Link
            href={`/audit?applicationId=${encodeURIComponent(applicationId)}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
          >
            <span>Open Global Audit Log</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      <ChainVerifierCard
        mode="application"
        result={lastVerifyResult}
        isPending={verifyMutation.isPending}
        error={verifyError}
        onVerify={() => void handleVerify()}
      />

      {auditQuery.isError ? (
        <Card className="border-red-200 bg-red-50/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs text-red-900">
            <span>
              {auditQuery.error instanceof ApiError
                ? formatApiErrorMessage(auditQuery.error)
                : "Unable to load application audit events."}
            </span>
            <Button variant="outline" size="sm" onClick={() => void auditQuery.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <AuditTimeline
          events={auditQuery.data?.events ?? []}
          problems={lastVerifyResult?.problems}
          isLoading={auditQuery.isLoading}
        />
      )}
    </div>
  );
}
