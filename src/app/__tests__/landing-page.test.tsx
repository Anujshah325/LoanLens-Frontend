import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

import HomePage from "@/app/page";
import { ReviewerRole, type ReviewerView } from "@/lib/types";

const DEV_INTAKE: ReviewerView = {
  id: "11111111-1111-4111-8111-111111111111",
  display_name: "Dev Intake Officer",
  email: "dev-intake@loanlens.local",
  role: ReviewerRole.INTAKE,
  is_active: true,
  created_at: "2026-12-06T00:00:00Z",
  last_used_at: null,
  deactivated_at: null,
};

let devEnabled = true;

const server = setupServer(
  http.get("/api/auth/session", () =>
    HttpResponse.json({ authenticated: false, reviewer: null }),
  ),
  http.get("/api/auth/dev-mode", () =>
    HttpResponse.json({ enabled: devEnabled }),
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
  http.post("/api/auth/dev-login", async ({ request }) => {
    const body = (await request.json()) as { role: ReviewerRole };
    return HttpResponse.json({
      reviewer: {
        ...DEV_INTAKE,
        role: body.role,
        display_name: `Dev ${body.role}`,
      },
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  pushMock.mockReset();
  devEnabled = true;
});
afterAll(() => server.close());

function renderHome() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <HomePage />
    </QueryClientProvider>,
  );
}

describe("HomePage Landing Portal", () => {
  it("renders landing overview and one-click dev role launchers without redirecting to /login", async () => {
    const user = userEvent.setup();
    renderHome();

    expect(
      await screen.findByText(/Review MSME loan applications faster/i),
    ).toBeInTheDocument();
    const intakeBtn = await screen.findByRole("button", { name: /Continue as Intake/i });
    expect(screen.getByRole("button", { name: /Continue as Underwriter/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue as Admin/i })).toBeInTheDocument();

    await user.click(intakeBtn);
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/applications"));
  });

  it("hides dev role launchers when dev_quick_login is disabled", async () => {
    devEnabled = false;
    renderHome();

    expect(
      await screen.findByRole("button", { name: /Sign In with Operator API Key/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Continue as Intake/i })).not.toBeInTheDocument();
  });
});
