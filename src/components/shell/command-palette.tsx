"use client";

import { ArrowRight, FileSearch, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { ApplicationStatusBadge, RiskTierBadge } from "@/components/ui/status-pills";
import { useQuickSearchApplications } from "@/lib/queries";
import { getNavItemsForRole } from "@/lib/rbac";
import { ReviewerRole } from "@/lib/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: ReviewerRole;
}

export function CommandPalette({ open, onOpenChange, role }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const { data: appsData, isLoading } = useQuickSearchApplications(open);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        onOpenChange(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const navShortcuts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getNavItemsForRole(role).filter(
      (item) => !q || item.label.toLowerCase().includes(q) || item.href.includes(q),
    );
  }, [query, role]);

  const matchingApps = useMemo(() => {
    const items = appsData?.items ?? [];
    const q = query.trim().toLowerCase();
    if (!q) {
      return items.slice(0, 6);
    }
    return items
      .filter(
        (app) =>
          app.business_name.toLowerCase().includes(q) ||
          app.applicant_name.toLowerCase().includes(q) ||
          (app.external_ref?.toLowerCase().includes(q) ?? false) ||
          app.id.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [appsData, query]);

  const trimmedUuid = query.trim();
  const isExactUuid = UUID_RE.test(trimmedUuid);
  const canReview = role === ReviewerRole.UNDERWRITER || role === ReviewerRole.ADMIN;

  if (!open) {
    return null;
  }

  function navigateTo(path: string) {
    onOpenChange(false);
    setQuery("");
    router.push(path);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/35 px-4 pt-20"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border-subtle px-4 py-3">
          <Search className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to LOS ref, business name, UUID, or page..."
            className="w-full bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close command palette"
            className="rounded p-1 text-ink-muted hover:bg-muted-well hover:text-ink-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {isExactUuid ? (
            <div className="mb-2 border-b border-border-subtle pb-2">
              <p className="px-2 py-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                Direct UUID Jump
              </p>
              <button
                type="button"
                onClick={() =>
                  navigateTo(
                    canReview ? `/applications/${trimmedUuid}/review` : `/applications/${trimmedUuid}`,
                  )
                }
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-accent-tint"
              >
                <span className="inline-flex items-center gap-2 font-mono text-xs text-accent">
                  <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
                  Open {trimmedUuid}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {navShortcuts.length > 0 ? (
            <div className="mb-2">
              <p className="px-2 py-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                Workspaces
              </p>
              {navShortcuts.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => navigateTo(item.href)}
                  className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm text-ink-primary hover:bg-muted-well"
                >
                  <span>{item.label}</span>
                  <span className="font-mono text-xs text-ink-muted">{item.href}</span>
                </button>
              ))}
            </div>
          ) : null}

          <div>
            <p className="px-2 py-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
              Applications {isLoading ? "(Loading...)" : ""}
            </p>
            {matchingApps.length === 0 && !isLoading ? (
              <p className="px-3 py-2 text-xs text-ink-muted">No matching applications cached.</p>
            ) : (
              matchingApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => navigateTo(`/applications/${app.id}`)}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted-well"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink-primary">{app.business_name}</p>
                    <p className="truncate font-mono text-[11px] text-ink-muted">
                      {app.external_ref ?? app.id.slice(0, 8)} · {app.policy_profile_key}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <RiskTierBadge tier={app.current_analysis_run?.risk_tier} compact />
                    <ApplicationStatusBadge status={app.status} />
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
