"use client";

import {
  ArrowRight,
  Calculator,
  FileUp,
  KeyRound,
  LockKeyhole,
  LogOut,
  Scale,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { HealthBadge } from "@/components/shell/health-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { useDevLogin, useDevMode, useLogout, useSession } from "@/lib/queries";
import { roleLabel } from "@/lib/labels";
import { getDefaultRouteForRole } from "@/lib/rbac";
import { ReviewerRole } from "@/lib/types";
import { cn } from "@/lib/utils";

interface DevRoleOption {
  role: ReviewerRole;
  title: string;
  subtitle: string;
  cta: string;
  destinationHint: string;
  accentClasses: string;
  icon: typeof FileUp;
}

const DEV_ROLE_OPTIONS: readonly DevRoleOption[] = [
  {
    role: ReviewerRole.INTAKE,
    title: "Intake Officer",
    subtitle:
      "Create loan applications, check the borrower's PAN and GSTIN, and upload their documents.",
    cta: "Continue as Intake",
    destinationHint: "/applications",
    accentClasses: "border-sky-200 bg-sky-50 text-sky-800",
    icon: FileUp,
  },
  {
    role: ReviewerRole.UNDERWRITER,
    title: "Underwriter",
    subtitle:
      "Work through the review queue, check the evidence behind each finding, and record the final decision.",
    cta: "Continue as Underwriter",
    destinationHint: "/queue",
    accentClasses: "border-emerald-200 bg-emerald-50 text-emerald-800",
    icon: Scale,
  },
  {
    role: ReviewerRole.ADMIN,
    title: "Administrator",
    subtitle:
      "View lending policies, check the audit trail, and manage team members and their access keys.",
    cta: "Continue as Admin",
    destinationHint: "/applications",
    accentClasses: "border-indigo-200 bg-indigo-50 text-indigo-800",
    icon: Users,
  },
];

interface PipelineHighlight {
  step: string;
  title: string;
  description: string;
  icon: typeof FileUp;
}

const PIPELINE_HIGHLIGHTS: readonly PipelineHighlight[] = [
  {
    step: "01",
    title: "Upload documents",
    description:
      "Upload one combined file or each document separately. PDFs and photos are both read, including scans.",
    icon: FileUp,
  },
  {
    step: "02",
    title: "Check the numbers",
    description:
      "Bank transactions are checked against running balances, then revenue, existing EMIs and FOIR are worked out exactly.",
    icon: Calculator,
  },
  {
    step: "03",
    title: "Underwriter decides",
    description:
      "Each case gets a risk tier with links to the exact page behind every finding. A person always makes the decision — never the AI.",
    icon: UserCheck,
  },
  {
    step: "04",
    title: "Full audit trail",
    description:
      "Every step and decision is recorded in a tamper-evident log that cannot be edited afterwards.",
    icon: LockKeyhole,
  },
];

export default function HomePage() {
  const router = useRouter();
  const { data: session, isLoading: sessionLoading } = useSession();
  const devModeQuery = useDevMode();
  const devLoginMutation = useDevLogin();
  const logoutMutation = useLogout();
  const [pendingRole, setPendingRole] = useState<ReviewerRole | null>(null);

  const isAuthenticated = Boolean(session?.authenticated && session.reviewer);
  const currentReviewer = session?.reviewer ?? null;
  const devQuickLoginEnabled = devModeQuery.data?.enabled === true;

  async function handleDevRoleLaunch(role: ReviewerRole) {
    setPendingRole(role);
    try {
      const result = await devLoginMutation.mutateAsync(role);
      router.push(getDefaultRouteForRole(result.reviewer.role));
    } catch {
      setPendingRole(null);
    }
  }

  async function handleSignOut() {
    await logoutMutation.mutateAsync();
  }

  const devLoginError =
    devLoginMutation.error instanceof ApiError
      ? formatApiErrorMessage(devLoginMutation.error)
      : devLoginMutation.error
        ? "Could not sign in. Check that the LoanLens server is running and try again."
        : null;

  return (
    <div className="min-h-[calc(100vh-2rem)] bg-canvas text-ink-primary">
      <header className="border-b border-border-subtle bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 font-mono text-xs font-semibold text-white">
              LL
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-ink-primary">LoanLens</p>
              <p className="text-[11px] text-ink-muted">MSME loan underwriting</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <HealthBadge />
            {isAuthenticated && currentReviewer ? (
              <>
                <div className="hidden items-center gap-1.5 rounded-md border border-border-subtle bg-canvas px-2.5 py-1 text-xs sm:flex">
                  <span className="font-medium text-ink-primary">
                    {currentReviewer.display_name}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    · {roleLabel(currentReviewer.role)}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSignOut()}
                  disabled={logoutMutation.isPending}
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </Button>
              </>
            ) : (
              <Link href="/login">
                <Button variant="outline" size="sm">
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign in</span>
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-5 py-8">
        <section className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Verified figures · A person makes every decision</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-ink-primary sm:text-4xl">
              Review MSME loan applications faster, with every number checked.
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-ink-secondary">
              LoanLens reads the borrower&apos;s documents, checks bank statements line by line,
              compares what was declared with what the documents show, and links every finding to
              the page it came from. An underwriter then reviews the case and makes the call.
            </p>

            {isAuthenticated && currentReviewer ? (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href={getDefaultRouteForRole(currentReviewer.role)}>
                  <Button size="lg">
                    <span>
                      Open{" "}
                      {currentReviewer.role === ReviewerRole.UNDERWRITER
                        ? "review queue"
                        : "applications"}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link href="/policies">
                  <Button variant="outline" size="lg">
                    <span>View lending policies</span>
                  </Button>
                </Link>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-5">
            <Card className="border-border-strong bg-surface shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <span>
                    {devQuickLoginEnabled ? "Quick sign-in (development)" : "Sign in"}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-ink-secondary">
                {sessionLoading || devModeQuery.isLoading ? (
                  <div className="space-y-2 py-2">
                    <div className="h-9 animate-pulse rounded-md bg-muted-well" />
                    <div className="h-9 animate-pulse rounded-md bg-muted-well" />
                  </div>
                ) : devQuickLoginEnabled ? (
                  <>
                    <p>
                      Pick a role below to start straight away, with no access key needed. This is
                      only available on development setups. Each role signs in as a separate person,
                      so the person who creates an application cannot also approve it.
                    </p>
                    <div className="rounded-md border border-border-subtle bg-canvas px-3 py-2 text-[11px] text-ink-muted">
                      Tip: submit an application as <strong>Intake Officer</strong>, then come back here
                      and switch to <strong>Underwriter</strong> to approve or reject it.
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <p>
                      Sign in with the API key your administrator gave you (it starts with{" "}
                      <span className="font-mono">ll_</span>).
                    </p>
                    <Link href="/login" className="block">
                      <Button className="w-full">
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sign in with operator API key</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </section>

        {devQuickLoginEnabled ? (
          <section aria-labelledby="dev-role-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="dev-role-heading" className="text-base font-semibold text-ink-primary">
                  Choose a role to sign in
                </h2>
                <p className="text-xs text-ink-secondary">
                  You can switch roles at any time from this page.
                </p>
              </div>
              <Link
                href="/login"
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Have an access key? Sign in with it</span>
              </Link>
            </div>

            {devLoginError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800"
              >
                {devLoginError}
              </div>
            ) : null}

            <div className="grid gap-4 md:grid-cols-3">
              {DEV_ROLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isBusy = devLoginMutation.isPending && pendingRole === opt.role;
                const isCurrentRole = currentReviewer?.role === opt.role;
                return (
                  <Card
                    key={opt.role}
                    className={cn(
                      "flex flex-col justify-between transition-shadow hover:shadow-sm",
                      isCurrentRole && "ring-2 ring-blue-700/60",
                    )}
                  >
                    <CardContent className="space-y-4 p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "flex h-9 w-9 items-center justify-center rounded-lg border",
                              opt.accentClasses,
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div>
                            <h3 className="text-sm font-semibold text-ink-primary">{opt.title}</h3>
                          </div>
                        </div>
                        {isCurrentRole ? (
                          <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                            Active
                          </span>
                        ) : null}
                      </div>

                      <p className="text-xs leading-relaxed text-ink-secondary">{opt.subtitle}</p>

                      <Button
                        type="button"
                        className="w-full"
                        variant={isCurrentRole ? "primary" : "outline"}
                        disabled={devLoginMutation.isPending}
                        onClick={() => void handleDevRoleLaunch(opt.role)}
                      >
                        <span>{isBusy ? "Signing in..." : opt.cta}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="pipeline-heading" className="space-y-3 pt-2">
          <h2 id="pipeline-heading" className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
            How it works
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.step} className="bg-surface">
                  <CardContent className="space-y-2.5 p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-blue-700">
                        {item.step}
                      </span>
                      <Icon className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                    </div>
                    <h3 className="text-xs font-semibold text-ink-primary">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-ink-secondary">{item.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
