"use client";

import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, formatApiErrorMessage } from "@/lib/errors";
import { useLogin, useSession } from "@/lib/queries";
import { sanitizeRedirectPath } from "@/lib/rbac";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const reasonParam = searchParams.get("reason");

  const { data: session } = useSession();
  const loginMutation = useLogin();

  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  useEffect(() => {
    if (session?.authenticated && session.reviewer) {
      const target = sanitizeRedirectPath(nextParam, session.reviewer.role);
      router.replace(target);
    }
  }, [session, nextParam, router]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setClientError(null);
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setClientError("Enter your LoanLens API key (starts with ll_).");
      return;
    }

    try {
      const result = await loginMutation.mutateAsync(trimmed);
      // Clear raw key from state immediately after sealing HttpOnly cookie (FR-13).
      setApiKey("");
      const target = sanitizeRedirectPath(nextParam, result.reviewer.role);
      router.replace(target);
    } catch {
      // Rendered safely from loginMutation.error below.
    }
  }

  const serverError =
    loginMutation.error instanceof ApiError
      ? formatApiErrorMessage(loginMutation.error)
      : loginMutation.error
        ? "Sign-in failed. Verify the backend server is reachable."
        : null;

  const displayedError = clientError ?? serverError;

  return (
    <main className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-4 text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to LoanLens Home</span>
        </Link>
      </div>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
          Sign in to LoanLens
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          MSME Credit Underwriting Workbench · Lender Personnel Only
        </p>
      </div>

      {reasonParam === "session_expired" ? (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
        >
          Your session expired or your API key was rotated. Sign in again with an active key.
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            <span>Operator API Key</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="api-key-input"
                className="mb-1.5 block text-xs font-medium text-ink-secondary"
              >
                Operator API Key (X-API-Key)
              </label>
              <div className="relative">
                <input
                  id="api-key-input"
                  name="api_key"
                  type={showKey ? "text" : "password"}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="ll_..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  disabled={loginMutation.isPending}
                  aria-invalid={displayedError ? "true" : "false"}
                  className="w-full rounded-md border border-border-strong bg-white py-2 pr-10 pl-3 font-mono text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:ring-2 focus:ring-blue-700/20 focus:outline-none disabled:bg-muted-well"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-muted hover:text-ink-primary"
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-ink-muted">
                Keys are sealed inside an <span className="font-mono">HttpOnly</span> cookie on the
                BFF server and never stored in browser storage.
              </p>
            </div>

            {displayedError ? (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                {displayedError}
              </div>
            ) : null}

            <Button
              type="submit"
              className="w-full"
              disabled={loginMutation.isPending}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{loginMutation.isPending ? "Verifying Key..." : "Sign In"}</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-sm text-ink-secondary">
          Loading sign-in...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
