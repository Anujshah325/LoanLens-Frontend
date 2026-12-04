import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
const pushMock = vi.fn();
let currentPathname = "/queue";
let currentSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
  usePathname: () => currentPathname,
  useSearchParams: () => currentSearchParams,
}));

import LoginPage from "@/app/login/page";
import { AppShell } from "@/components/shell/app-shell";
import { RoleGuard } from "@/components/shell/role-guard";
import { ReviewerRole, type ReviewerView } from "@/lib/types";

const UW_REVIEWER: ReviewerView = {
  id: "11111111-1111-1111-1111-111111111111",
  display_name: "Meera Nair",
  email: "meera@lender.test",
  role: ReviewerRole.UNDERWRITER,
  is_active: true,
  created_at: "2026-12-01T00:00:00Z",
  last_used_at: null,
  deactivated_at: null,
};

const INTAKE_REVIEWER: ReviewerView = {
  ...UW_REVIEWER,
  id: "22222222-2222-2222-2222-222222222222",
  display_name: "Arjun Ops",
  role: ReviewerRole.INTAKE,
};

let activeSession: ReviewerView | null = null;

const server = setupServer(
  http.get("/api/auth/session", () =>
    HttpResponse.json({ authenticated: activeSession !== null, reviewer: activeSession }),
  ),
  http.get("/api/proxy-health", () =>
    HttpResponse.json({
      status: "ready",
      database: "connected",
      storage: "connected",
      checkpointer: "AsyncPostgresSaver",
      version: "1.1.0",
    }),
  ),
  http.get("/api/proxy/applications", () =>
    HttpResponse.json({ items: [], next_cursor: null }),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  replaceMock.mockReset();
  pushMock.mockReset();
  activeSession = null;
  currentPathname = "/queue";
  currentSearchParams = new URLSearchParams();
  localStorage.clear();
});
afterAll(() => server.close());

beforeEach(() => {
  localStorage.clear();
});

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("LoginPage & AppShell", () => {
  it("shows invalid API key errors and redirects valid login without touching localStorage", async () => {
    const user = userEvent.setup();
    server.use(
      http.post("/api/auth/login", async ({ request }) => {
        const body = (await request.json()) as { api_key: string };
        if (body.api_key === "ll_bad_key") {
          return HttpResponse.json(
            {
              error: {
                code: "ERR_INVALID_API_KEY",
                message: "API key is invalid or inactive.",
                request_id: "r1",
              },
            },
            { status: 403 },
          );
        }
        return HttpResponse.json({ reviewer: UW_REVIEWER }, { status: 200 });
      }),
    );

    renderWithQuery(<LoginPage />);

    const input = await screen.findByLabelText(/Operator API Key/i);
    await user.type(input, "ll_bad_key");
    await user.click(screen.getByRole("button", { name: /Sign In/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("API key is invalid or inactive.");

    await user.clear(input);
    await user.type(input, "ll_valid_uw_key");
    await user.click(screen.getByRole("button", { name: /Sign In/i }));

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/queue"));
    expect(localStorage.length).toBe(0);
  });

  it("filters nav by role, enforces RoleGuard, renders HealthBadge, and opens CommandPalette on Ctrl+K", async () => {
    activeSession = INTAKE_REVIEWER;
    currentPathname = "/admin/reviewers";

    renderWithQuery(
      <AppShell>
        <RoleGuard allowedRoles={[ReviewerRole.ADMIN]}>
          <div>Secret Admin Content</div>
        </RoleGuard>
      </AppShell>,
    );

    expect(await screen.findByText("Access Restricted")).toBeInTheDocument();
    expect(screen.queryByText("Secret Admin Content")).not.toBeInTheDocument();

    // INTAKE sidebar hides Audit Chain and Team & Keys
    expect(screen.getByText("Applications")).toBeInTheDocument();
    expect(screen.queryByText("Audit Chain")).not.toBeInTheDocument();
    expect(screen.queryByText("Team & Keys")).not.toBeInTheDocument();

    // Health badge reaches API Ready
    expect(await screen.findByText("API Ready")).toBeInTheDocument();

    // Keyboard Ctrl+K opens CommandPalette, Escape closes it
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(
      await screen.findByRole("dialog", { name: /Global command palette/i }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: /Global command palette/i }),
      ).not.toBeInTheDocument(),
    );
  });
});
