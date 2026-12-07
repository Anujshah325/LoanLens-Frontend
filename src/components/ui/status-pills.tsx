import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Clock,
  Eye,
  FileText,
  Loader2,
  OctagonAlert,
  ShieldAlert,
  TriangleAlert,
  XCircle,
} from "lucide-react";

import { textMethodLabel } from "@/lib/labels";
import { ApplicationStatus, Severity, TextMethod } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  ApplicationStatus,
  { label: string; classes: string; icon: typeof CircleDot }
> = {
  [ApplicationStatus.DRAFT]: {
    label: "Draft",
    classes: "border-slate-200 bg-slate-100 text-slate-700",
    icon: CircleDot,
  },
  [ApplicationStatus.SUBMITTED]: {
    label: "Submitted",
    classes: "border-sky-200 bg-sky-50 text-sky-700",
    icon: Clock,
  },
  [ApplicationStatus.PROCESSING]: {
    label: "Processing",
    classes: "border-sky-200 bg-sky-50 text-sky-700",
    icon: Loader2,
  },
  [ApplicationStatus.IN_REVIEW]: {
    label: "In Review",
    classes: "border-amber-200 bg-amber-50 text-amber-800",
    icon: ShieldAlert,
  },
  [ApplicationStatus.REFERRED_FOR_SANCTION]: {
    label: "Referred for Sanction",
    classes: "border-emerald-200 bg-emerald-50 text-emerald-800",
    icon: CheckCircle2,
  },
  [ApplicationStatus.REJECTED]: {
    label: "Rejected",
    classes: "border-red-200 bg-red-50 text-red-800",
    icon: XCircle,
  },
  [ApplicationStatus.FAILED]: {
    label: "Failed",
    classes: "border-red-200 bg-red-50 text-red-800",
    icon: AlertCircle,
  },
};

export function ApplicationStatusBadge({
  status,
  className,
}: {
  status: ApplicationStatus;
  className?: string;
}) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        meta.classes,
        className,
      )}
    >
      <Icon
        className={cn("h-3.5 w-3.5", status === ApplicationStatus.PROCESSING && "animate-spin")}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}

const TIER_CLASSES: Record<number, { label: string; classes: string }> = {
  1: { label: "Tier 1 · Low Risk", classes: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  2: { label: "Tier 2 · Moderate", classes: "border-sky-200 bg-sky-50 text-sky-800" },
  3: { label: "Tier 3 · Elevated", classes: "border-amber-200 bg-amber-50 text-amber-800" },
  4: { label: "Tier 4 · Critical", classes: "border-red-200 bg-red-50 text-red-800" },
};

export function RiskTierBadge({
  tier,
  compact = false,
  className,
}: {
  tier: number | null | undefined;
  compact?: boolean;
  className?: string;
}) {
  if (!tier || !(tier in TIER_CLASSES)) {
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-500",
          className,
        )}
      >
        T—
      </span>
    );
  }
  const meta = TIER_CLASSES[tier]!;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold",
        meta.classes,
        className,
      )}
    >
      {compact ? `T${tier}` : meta.label}
    </span>
  );
}

const SEVERITY_META: Record<Severity, { classes: string; icon: typeof CircleDot }> = {
  [Severity.CRITICAL]: {
    classes: "border-red-200 bg-red-50 text-red-800",
    icon: OctagonAlert,
  },
  [Severity.HIGH]: {
    classes: "border-amber-200 bg-amber-50 text-amber-800",
    icon: TriangleAlert,
  },
  [Severity.MEDIUM]: {
    classes: "border-sky-200 bg-sky-50 text-sky-800",
    icon: AlertCircle,
  },
  [Severity.LOW]: {
    classes: "border-slate-200 bg-slate-100 text-slate-700",
    icon: CircleDot,
  },
};

export function SeverityBadge({
  severity,
  className,
}: {
  severity: Severity;
  className?: string;
}) {
  const meta = SEVERITY_META[severity];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
        meta.classes,
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span>{severity}</span>
    </span>
  );
}

export function TextMethodBadge({
  method,
  className,
}: {
  method: TextMethod;
  className?: string;
}) {
  const isVision = method === TextMethod.LLM_VISION || method === TextMethod.MIXED;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium",
        isVision
          ? "border-amber-300 bg-amber-50 text-amber-900"
          : "border-slate-200 bg-slate-100 text-slate-700",
        className,
      )}
    >
      {isVision ? (
        <Eye className="h-3 w-3" aria-hidden="true" />
      ) : (
        <FileText className="h-3 w-3" aria-hidden="true" />
      )}
      <span title={method}>{textMethodLabel(method)}</span>
    </span>
  );
}
