"use client";

import {
  FileSearch,
  FolderKanban,
  Inbox,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Search,
  Shield,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { CommandPalette } from "@/components/shell/command-palette";
import { HealthBadge } from "@/components/shell/health-badge";
import { Button } from "@/components/ui/button";
import { setGlobalUnauthorizedHandler } from "@/lib/api-client";
import { useLogout, useSession } from "@/lib/queries";
import { getNavItemsForRole, type NavItemConfig } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const ICONS: Record<NavItemConfig["icon"], typeof Inbox> = {
  inbox: Inbox,
  folder: FolderKanban,
  plus: PlusCircle,
  shield: Shield,
  "file-search": FileSearch,
  users: Users,
};

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isLoading } = useSession();
  const logoutMutation = useLogout();

  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    setGlobalUnauthorizedHandler(() => {
      router.replace("/login?reason=session_expired");
    });
    return () => setGlobalUnauthorizedHandler(null);
  }, [router]);

  useEffect(() => {
    if (!isLoading && (!session || !session.authenticated || !session.reviewer)) {
      const next = pathname && pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [isLoading, session, pathname, router]);

  if (isLoading || !session?.authenticated || !session.reviewer) {
    return (
      <div className="flex min-h-[calc(100vh-2rem)] items-center justify-center bg-canvas text-sm text-ink-secondary">
        Verifying session...
      </div>
    );
  }

  const reviewer = session.reviewer;
  const navItems = getNavItemsForRole(reviewer.role);

  async function handleLogout() {
    await logoutMutation.mutateAsync();
    router.replace("/login");
  }

  return (
    <div className="flex min-h-[calc(100vh-2rem)] bg-canvas text-ink-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-blue-700 focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <aside
        aria-label="Primary navigation"
        className={cn(
          "no-print flex shrink-0 flex-col border-r border-border-subtle bg-surface transition-[width] duration-150",
          collapsed ? "w-16" : "w-56",
        )}
      >
        <div className="flex h-13 items-center justify-between border-b border-border-subtle px-3">
          {!collapsed ? (
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="flex h-6 w-6 items-center justify-center rounded bg-blue-700 font-mono text-xs text-white">
                LL
              </span>
              <span className="text-sm">LoanLens</span>
            </Link>
          ) : (
            <span className="mx-auto flex h-6 w-6 items-center justify-center rounded bg-blue-700 font-mono text-xs text-white">
              LL
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded p-1 text-ink-muted hover:bg-muted-well hover:text-ink-primary"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav aria-label="Workspace sections" className="flex-1 space-y-1 p-2">
          {navItems.map((item) => {
            const Icon = ICONS[item.icon];
            const isActive =
              pathname === item.href ||
              (item.href !== "/applications" && pathname.startsWith(`${item.href}/`)) ||
              (item.href === "/applications" &&
                pathname.startsWith("/applications/") &&
                pathname !== "/applications/new");

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-accent-tint text-accent"
                    : "text-ink-secondary hover:bg-muted-well hover:text-ink-primary",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border-subtle p-2">
          <div className={cn("rounded-md bg-muted-well px-2.5 py-2", collapsed && "px-1 text-center")}>
            {!collapsed ? (
              <>
                <p className="truncate text-xs font-semibold text-ink-primary">
                  {reviewer.display_name}
                </p>
                <p className="font-mono text-[11px] text-ink-muted">{reviewer.role}</p>
              </>
            ) : (
              <span className="font-mono text-[10px] font-semibold text-ink-secondary">
                {reviewer.role.slice(0, 3)}
              </span>
            )}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-13 items-center justify-between gap-3 border-b border-border-subtle bg-surface px-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-border-subtle bg-canvas px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:border-border-strong hover:text-ink-primary"
            >
              <Search className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span>Quick jump to case or workspace...</span>
              <kbd className="hidden rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted sm:inline">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <HealthBadge />
            <div className="hidden items-center gap-1.5 rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs md:flex">
              <span className="font-medium text-ink-primary">{reviewer.display_name}</span>
              <span className="font-mono text-[11px] text-ink-muted">· {reviewer.role}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              disabled={logoutMutation.isPending}
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-5 focus:outline-none">
          {children}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} role={reviewer.role} />
    </div>
  );
}
