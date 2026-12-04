"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useSession } from "@/lib/queries";
import { getDefaultRouteForRole } from "@/lib/rbac";

export default function HomePage() {
  const router = useRouter();
  const { data: session, isLoading } = useSession();

  useEffect(() => {
    if (isLoading) {
      return;
    }
    if (!session?.authenticated || !session.reviewer) {
      router.replace("/login");
      return;
    }
    router.replace(getDefaultRouteForRole(session.reviewer.role));
  }, [isLoading, session, router]);

  return (
    <main className="flex min-h-[calc(100vh-2rem)] items-center justify-center bg-canvas text-sm text-ink-secondary">
      Redirecting to LoanLens workbench...
    </main>
  );
}
