"use client";

import {
  AlertTriangle,
  Loader2,
  OctagonAlert,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import type { AuditChainVerifyResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ChainVerifierCardProps {
  mode: "application" | "global";
  result: AuditChainVerifyResponse | null;
  isPending: boolean;
  error: ApiError | Error | string | null;
  fromSeq?: string;
  toSeq?: string;
  onFromSeqChange?: (val: string) => void;
  onToSeqChange?: (val: string) => void;
  validationError?: string | null;
  onVerify: () => void;
}

const PROBLEM_LABELS: Record<
  AuditChainVerifyResponse["problems"][number]["problem"],
  string
> = {
  HASH_MISMATCH: "HASH_MISMATCH · Recomputed SHA-256 differs from self_hash",
  PREV_LINK_MISMATCH: "PREV_LINK_MISMATCH · prev_hash broken vs preceding self_hash",
  PAYLOAD_HASH_MISMATCH: "PAYLOAD_HASH_MISMATCH · Canonical JSON payload altered",
  SEQ_GAP: "SEQ_GAP · Missing sequence number in append-only stream",
};

export function ChainVerifierCard({
  mode,
  result,
  isPending,
  error,
  fromSeq = "",
  toSeq = "",
  onFromSeqChange,
  onToSeqChange,
  validationError = null,
  onVerify,
}: ChainVerifierCardProps) {
  const errorText =
    error === null
      ? null
      : typeof error === "string"
        ? error
        : error instanceof ApiError
          ? error.code === "ERR_RATE_LIMITED" || error.status === 429
            ? "Rate limit reached (max 10 verifications/minute) — wait a few seconds before re-verifying."
            : formatApiErrorMessage(error)
          : error.message || "Unable to verify audit hash chain.";

  return (
    <Card
      className={cn(
        result
          ? result.chain_intact
            ? "border-emerald-200 bg-emerald-50/40"
            : "border-red-300 bg-red-50/50"
          : "",
      )}
    >
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 bg-surface/80">
        <div className="flex items-center gap-2">
          {result ? (
            result.chain_intact ? (
              <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-red-700" aria-hidden="true" />
            )
          ) : (
            <ShieldCheck className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          )}
          <div>
            <CardTitle>
              {mode === "global"
                ? "Global SHA-256 Hash-Chain Verifier"
                : "Application Audit Chain Verification"}
            </CardTitle>
            <p className="text-xs text-ink-secondary">
              {mode === "global"
                ? "Recomputes payload_hash, prev_hash links, and self_hash across append-only audit_events."
                : "Verifies the global hash chain through this application's latest recorded event."}
            </p>
          </div>
        </div>

        <Button
          variant={result && !result.chain_intact ? "danger" : "primary"}
          size="sm"
          disabled={isPending}
          onClick={onVerify}
        >
          {isPending ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Verifying Chain...</span>
            </>
          ) : (
            <span>Verify Hash Chain</span>
          )}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4 bg-surface p-4 text-xs">
        {mode === "global" ? (
          <div className="grid gap-3 rounded-md border border-border-subtle bg-slate-50/70 p-3 sm:grid-cols-2 lg:max-w-md">
            <div>
              <label
                htmlFor="audit-from-seq"
                className="mb-1 block text-[11px] font-medium text-ink-secondary"
              >
                From Seq (default 1)
              </label>
              <input
                id="audit-from-seq"
                type="number"
                min={1}
                step={1}
                placeholder="1"
                value={fromSeq}
                onChange={(e) => onFromSeqChange?.(e.target.value)}
                className="h-8 w-full rounded-md border border-border-subtle bg-surface px-2.5 font-mono text-xs text-ink-primary"
              />
            </div>
            <div>
              <label
                htmlFor="audit-to-seq"
                className="mb-1 block text-[11px] font-medium text-ink-secondary"
              >
                To Seq (optional)
              </label>
              <input
                id="audit-to-seq"
                type="number"
                min={1}
                step={1}
                placeholder="Latest"
                value={toSeq}
                onChange={(e) => onToSeqChange?.(e.target.value)}
                className="h-8 w-full rounded-md border border-border-subtle bg-surface px-2.5 font-mono text-xs text-ink-primary"
              />
            </div>
          </div>
        ) : null}

        {validationError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        ) : null}

        {errorText ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{errorText}</span>
          </div>
        ) : null}

        {!result ? (
          <p className="text-ink-secondary">
            Click <span className="font-semibold text-ink-primary">Verify Hash Chain</span> to run
            cryptographic verification on demand (rate limit: 10 requests/minute).
          </p>
        ) : result.chain_intact ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/70 p-3.5 text-emerald-950"
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Cryptographic Chain Intact — Verified {result.events_checked} consecutive events
                (SHA-256 payload &amp; prev_hash links valid).
              </p>
              <p className="text-[11px] text-emerald-800">
                Zero sequence gaps, zero payload mutations, zero broken links detected.
              </p>
            </div>
          </div>
        ) : (
          <div role="alert" className="space-y-3 rounded-md border border-red-300 bg-red-50/70 p-3.5 text-red-950">
            <div className="flex items-start gap-2.5">
              <OctagonAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold">
                  Chain Integrity Alert — First broken sequence: #{result.first_broken_seq ?? "—"}
                </p>
                <p className="text-[11px] text-red-900">
                  Checked {result.events_checked} events and detected {result.problems.length}{" "}
                  cryptographic problem(s).
                </p>
              </div>
            </div>

            {result.problems.length > 0 ? (
              <div className="overflow-x-auto rounded border border-red-200 bg-surface">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-red-200 bg-red-50/60 text-[11px] font-semibold uppercase tracking-wide text-red-900">
                      <th className="px-3 py-2">Seq</th>
                      <th className="px-3 py-2">Problem Code</th>
                      <th className="px-3 py-2">Diagnosis</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-red-100">
                    {result.problems.map((p, idx) => (
                      <tr key={`${p.seq}-${p.problem}-${idx}`}>
                        <td className="px-3 py-2 font-mono font-semibold text-red-900">
                          #{p.seq}
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-flex rounded border border-red-300 bg-red-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-800">
                            {p.problem}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-ink-secondary">
                          {PROBLEM_LABELS[p.problem] ?? p.problem}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
