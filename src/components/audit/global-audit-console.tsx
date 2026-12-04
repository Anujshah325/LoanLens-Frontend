"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import { ApplicationAuditPanel } from "@/components/audit/application-audit-panel";
import { ChainVerifierCard } from "@/components/audit/chain-verifier-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError } from "@/lib/errors";
import { useGlobalAuditVerify } from "@/lib/queries";
import type { AuditChainVerifyResponse } from "@/lib/types";

export function GlobalAuditConsole() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialAppId = searchParams.get("applicationId") ?? "";

  const [fromSeqInput, setFromSeqInput] = useState("1");
  const [toSeqInput, setToSeqInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [lastVerifyResult, setLastVerifyResult] = useState<AuditChainVerifyResponse | null>(null);
  const [verifyError, setVerifyError] = useState<ApiError | Error | null>(null);
  const [appIdDraft, setAppIdDraft] = useState(initialAppId);

  const globalVerifyMutation = useGlobalAuditVerify();

  async function handleGlobalVerify() {
    setValidationError(null);
    setVerifyError(null);

    const parsedFrom = fromSeqInput.trim() === "" ? 1 : Number.parseInt(fromSeqInput.trim(), 10);
    const parsedTo =
      toSeqInput.trim() === "" ? null : Number.parseInt(toSeqInput.trim(), 10);

    if (!Number.isInteger(parsedFrom) || parsedFrom < 1) {
      setValidationError("from_seq must be an integer ≥ 1.");
      return;
    }
    if (parsedTo !== null && (!Number.isInteger(parsedTo) || parsedTo < 1)) {
      setValidationError("to_seq must be an integer ≥ 1.");
      return;
    }
    if (parsedTo !== null && parsedFrom > parsedTo) {
      setValidationError("from_seq must be less than or equal to to_seq.");
      return;
    }

    try {
      const res = await globalVerifyMutation.mutateAsync({
        fromSeq: parsedFrom,
        toSeq: parsedTo,
      });
      setLastVerifyResult(res);
    } catch (err) {
      setVerifyError(err instanceof Error ? err : new Error("Global verification failed."));
    }
  }

  function handleInspectApplication(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = appIdDraft.trim();
    const next = new URLSearchParams(searchParams.toString());
    if (cleaned) {
      next.set("applicationId", cleaned);
    } else {
      next.delete("applicationId");
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
          Audit Chain Verification Console
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Cryptographic SHA-256 hash-chain verifier across append-only audit_events and case-level
          timelines.
        </p>
      </div>

      <ChainVerifierCard
        mode="global"
        result={lastVerifyResult}
        isPending={globalVerifyMutation.isPending}
        error={verifyError}
        fromSeq={fromSeqInput}
        toSeq={toSeqInput}
        onFromSeqChange={setFromSeqInput}
        onToSeqChange={setToSeqInput}
        validationError={validationError}
        onVerify={() => void handleGlobalVerify()}
      />

      <Card>
        <CardHeader>
          <CardTitle>Inspect Application Audit Trail</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleInspectApplication} className="flex flex-wrap gap-2">
            <label htmlFor="audit-app-id-input" className="sr-only">
              Application UUID
            </label>
            <input
              id="audit-app-id-input"
              type="text"
              value={appIdDraft}
              onChange={(e) => setAppIdDraft(e.target.value)}
              placeholder="Enter Application UUID to inspect its event timeline..."
              className="h-9 min-w-[260px] flex-1 rounded-md border border-border-subtle bg-surface px-3 font-mono text-xs text-ink-primary"
            />
            <Button type="submit" variant="outline" size="sm">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load Case Events</span>
            </Button>
          </form>

          {initialAppId ? (
            <ApplicationAuditPanel applicationId={initialAppId} showGlobalLogLink={false} />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
