import { FileText, ShieldCheck } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/format";
import { formatDocTypeLabel } from "@/lib/policy-utils";
import type { PolicyListItem } from "@/lib/types";

export interface PolicyGuardrailSummaryProps {
  policy: PolicyListItem;
  className?: string;
}

export function PolicyGuardrailSummary({ policy, className }: PolicyGuardrailSummaryProps) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>{policy.name}</span>
          </CardTitle>
          <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
            {policy.profile_key} · v{policy.version}
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-3 rounded-md border border-border-subtle bg-canvas p-3">
          <div>
            <p className="text-[11px] font-medium text-ink-secondary">Allowed Ticket Size</p>
            <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-ink-primary">
              {formatINR(policy.ticket_size.min, { decimals: 0 })} –{" "}
              {formatINR(policy.ticket_size.max, { decimals: 0 })}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-ink-secondary">Allowed Tenure</p>
            <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-ink-primary">
              {policy.tenure_months.min} – {policy.tenure_months.max} months
            </p>
          </div>
        </div>

        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
            <FileText className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span>Required Documents ({policy.required_documents.length})</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {policy.required_documents.map((doc) => (
              <span
                key={doc}
                className="rounded border border-border-subtle bg-muted-well px-2 py-0.5 font-mono text-[11px] text-ink-primary"
                title={formatDocTypeLabel(doc)}
              >
                {doc}
              </span>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
