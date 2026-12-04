"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export interface StaleRunDialogProps {
  open: boolean;
  message?: string | null;
  onReload: () => void;
  onClose?: () => void;
}

export function StaleRunDialog({
  open,
  message,
  onReload,
  onClose,
}: StaleRunDialogProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stale-run-dialog-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-md rounded-lg border border-amber-300 bg-surface p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-800">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2
              id="stale-run-dialog-title"
              className="text-sm font-semibold text-ink-primary"
            >
              A newer submission superseded this run
            </h2>
            <p className="text-xs leading-relaxed text-ink-secondary">
              {message ||
                "Another document submission started or completed while you were reviewing this case. Reload the latest review package before recording a decision."}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {onClose ? (
            <Button variant="ghost" size="sm" onClick={onClose}>
              Dismiss
            </Button>
          ) : null}
          <Button variant="primary" size="sm" onClick={onReload}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reload Latest Review Package</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
