import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { ReactNode } from "react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import AdminReviewersPage from "@/app/(workbench)/admin/reviewers/page";
import {
  ReviewerRole,
  type CreateReviewerPayload,
  type ReviewerListResponse,
  type ReviewerView,
  type ReviewerWithApiKeyResponse,
} from "@/lib/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/admin/reviewers",
  useSearchParams: () => new URLSearchParams(),
}));

const INITIAL_PAGE_1: ReviewerView[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    display_name: "Asha Admin",
    email: "asha.admin@loanlens.test",
    role: ReviewerRole.ADMIN,
    is_active: true,
    created_at: "2026-12-01T08:00:00Z",
    last_used_at: "2026-12-04T08:00:00Z",
    deactivated_at: null,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    display_name: "Vikram Underwriter",
    email: "vikram@loanlens.test",
    role: ReviewerRole.UNDERWRITER,
    is_active: true,
    created_at: "2026-12-02T09:30:00Z",
    last_used_at: null,
    deactivated_at: null,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    display_name: "Former Intake",
    email: null,
    role: ReviewerRole.INTAKE,
    is_active: false,
    created_at: "2026-11-28T10:00:00Z",
    last_used_at: "2026-11-29T12:00:00Z",
    deactivated_at: "2026-11-30T15:00:00Z",
  },
];

const INITIAL_PAGE_2: ReviewerView[] = [
  {
    id: "44444444-4444-4444-8444-444444444444",
    display_name: "Meera Ops",
    email: "meera@loanlens.test",
    role: ReviewerRole.UNDERWRITER,
    is_active: true,
    created_at: "2026-11-25T07:45:00Z",
    last_used_at: null,
    deactivated_at: null,
  },
];

let activeSessionRole: ReviewerRole = ReviewerRole.ADMIN;
let directoryPage1: ReviewerView[] = [];
let directoryPage2: ReviewerView[] = [];
let includeSecondPage = true;
let adminListRequestCount = 0;
let forceCreateRateLimit = false;
let lastCreateBody: CreateReviewerPayload | null = null;
let lastRotateId: string | null = null;

function resetServerFixtures() {
  activeSessionRole = ReviewerRole.ADMIN;
  directoryPage1 = INITIAL_PAGE_1.map((item) => ({ ...item }));
  directoryPage2 = INITIAL_PAGE_2.map((item) => ({ ...item }));
  includeSecondPage = true;
  adminListRequestCount = 0;
  forceCreateRateLimit = false;
  lastCreateBody = null;
  lastRotateId = null;
}

resetServerFixtures();

const server = setupServer(
  http.get("/api/auth/session", () => {
    const reviewer: ReviewerView = {
      id: "11111111-1111-4111-8111-111111111111",
      display_name: "Asha Admin",
      email: "asha.admin@loanlens.test",
      role: activeSessionRole,
      is_active: true,
      created_at: "2026-12-01T08:00:00Z",
      last_used_at: "2026-12-04T08:00:00Z",
      deactivated_at: null,
    };
    return HttpResponse.json({ authenticated: true, reviewer });
  }),

  http.get("/api/proxy/admin/reviewers", ({ request }) => {
    adminListRequestCount += 1;
    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");

    if (cursor === "2026-11-28T10:00:00Z|33333333-3333-4333-8333-333333333333") {
      const page2: ReviewerListResponse = {
        items: directoryPage2,
        next_cursor: null,
      };
      return HttpResponse.json(page2);
    }

    const page1: ReviewerListResponse = {
      items: directoryPage1,
      next_cursor: includeSecondPage
        ? "2026-11-28T10:00:00Z|33333333-3333-4333-8333-333333333333"
        : null,
    };
    return HttpResponse.json(page1);
  }),

  http.post("/api/proxy/admin/reviewers", async ({ request }) => {
    if (forceCreateRateLimit) {
      return HttpResponse.json(
        { error: { code: "ERR_RATE_LIMITED", message: "Rate limit reached — slow down." } },
        { status: 429 },
      );
    }
    const body = (await request.json()) as CreateReviewerPayload;
    lastCreateBody = body;

    const created: ReviewerView = {
      id: "55555555-5555-4555-8555-555555555555",
      display_name: body.display_name,
      email: body.email,
      role: body.role,
      is_active: true,
      created_at: "2026-12-04T09:00:00Z",
      last_used_at: null,
      deactivated_at: null,
    };
    directoryPage1 = [created, ...directoryPage1];

    const responsePayload: ReviewerWithApiKeyResponse = {
      ...created,
      api_key: "ll_live_created_secret_abc123",
    };
    return HttpResponse.json(responsePayload, { status: 201 });
  }),

  http.post("/api/proxy/admin/reviewers/:id/rotate-key", ({ params }) => {
    const id = String(params.id);
    lastRotateId = id;
    const found = [...directoryPage1, ...directoryPage2].find((item) => item.id === id);
    if (!found) {
      return HttpResponse.json(
        { error: { code: "ERR_NOT_FOUND", message: "Reviewer not found." } },
        { status: 404 },
      );
    }
    const responsePayload: ReviewerWithApiKeyResponse = {
      ...found,
      api_key: "ll_live_rotated_secret_xyz789",
    };
    return HttpResponse.json(responsePayload);
  }),

  http.post("/api/proxy/admin/reviewers/:id/deactivate", ({ params }) => {
    const id = String(params.id);
    const all = [...directoryPage1, ...directoryPage2];
    const target = all.find((item) => item.id === id);
    if (!target) {
      return HttpResponse.json(
        { error: { code: "ERR_NOT_FOUND", message: "Reviewer not found." } },
        { status: 404 },
      );
    }
    const activeAdmins = all.filter(
      (item) => item.is_active && item.role === ReviewerRole.ADMIN,
    );
    if (
      target.is_active &&
      target.role === ReviewerRole.ADMIN &&
      activeAdmins.length <= 1
    ) {
      return HttpResponse.json(
        {
          error: {
            code: "ERR_INVALID_STATE",
            message: "Cannot deactivate the last remaining active ADMIN reviewer.",
          },
        },
        { status: 409 },
      );
    }

    const updated: ReviewerView = {
      ...target,
      is_active: false,
      deactivated_at: "2026-12-04T09:15:00Z",
    };
    directoryPage1 = directoryPage1.map((item) => (item.id === id ? updated : item));
    directoryPage2 = directoryPage2.map((item) => (item.id === id ? updated : item));
    return HttpResponse.json(updated);
  }),
);

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  server.resetHandlers();
  resetServerFixtures();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});

function renderAdminPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }

  return render(<AdminReviewersPage />, { wrapper: Wrapper });
}

describe("Admin Reviewers Console (FE-12)", () => {
  it.each([ReviewerRole.INTAKE, ReviewerRole.UNDERWRITER])(
    "blocks non-admin role %s via RoleGuard with zero admin API requests",
    async (role) => {
      activeSessionRole = role;
      renderAdminPage();

      expect(await screen.findByText("Access Restricted")).toBeInTheDocument();
      expect(screen.getByText(role)).toBeInTheDocument();
      expect(adminListRequestCount).toBe(0);
    },
  );

  it("renders reviewer directory, disables deactivated row actions, and paginates via cursor", async () => {
    const user = userEvent.setup();
    renderAdminPage();

    expect(await screen.findByText("Asha Admin")).toBeInTheDocument();
    expect(screen.getByText("Vikram Underwriter")).toBeInTheDocument();
    expect(screen.getByText("Former Intake")).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Rotate Key — Former Intake" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Deactivate — Former Intake" }),
    ).toBeDisabled();

    const loadMoreBtn = screen.getByRole("button", { name: "Load More" });
    await user.click(loadMoreBtn);

    expect(await screen.findByText("Meera Ops")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
    });
  });

  it("provisions a reviewer, enforces OneTimeKeyModal acknowledgment, copies key, and wipes key on close", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const view = renderAdminPage();

    expect(await screen.findByText("Asha Admin")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Provision Reviewer/i }));

    const createDialog = screen.getByRole("dialog", { name: /Provision Reviewer/i });
    await user.type(within(createDialog).getByLabelText(/Display Name/i), "  Priya Nair ");
    await user.type(within(createDialog).getByLabelText(/Work Email/i), "priya@loanlens.test");
    await user.selectOptions(within(createDialog).getByLabelText(/Role/i), ReviewerRole.INTAKE);
    await user.click(within(createDialog).getByRole("button", { name: "Create Reviewer" }));

    await waitFor(() => {
      expect(lastCreateBody).toEqual({
        display_name: "Priya Nair",
        email: "priya@loanlens.test",
        role: ReviewerRole.INTAKE,
      });
    });

    const keyDialog = await screen.findByRole("dialog", {
      name: /Reviewer Provisioned — One-Time API Key/i,
    });
    expect(
      within(keyDialog).getByDisplayValue("ll_live_created_secret_abc123"),
    ).toBeInTheDocument();

    const doneButton = within(keyDialog).getByRole("button", { name: "Done" });
    expect(doneButton).toBeDisabled();

    await user.click(within(keyDialog).getByRole("button", { name: /Copy Key/i }));
    expect(writeText).toHaveBeenCalledWith("ll_live_created_secret_abc123");
    expect(await within(keyDialog).findByText("Copied")).toBeInTheDocument();

    const ackCheckbox = within(keyDialog).getByRole("checkbox", {
      name: /I have copied and stored this key securely — it cannot be retrieved again/i,
    });
    await user.click(ackCheckbox);
    expect(doneButton).toBeEnabled();

    await user.click(doneButton);

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(view.container.textContent).not.toContain("ll_live_created_secret_abc123");
    expect(screen.queryByDisplayValue("ll_live_created_secret_abc123")).not.toBeInTheDocument();
    expect(await screen.findByText("Priya Nair")).toBeInTheDocument();
  });

  it("rotates an active reviewer API key and reveals the replacement credential once", async () => {
    const user = userEvent.setup();
    renderAdminPage();

    expect(await screen.findByText("Vikram Underwriter")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Rotate Key — Vikram Underwriter" }),
    );

    await waitFor(() => {
      expect(lastRotateId).toBe("22222222-2222-4222-8222-222222222222");
    });

    const keyDialog = await screen.findByRole("dialog", {
      name: /API Key Rotated — New One-Time Credential/i,
    });
    expect(
      within(keyDialog).getByDisplayValue("ll_live_rotated_secret_xyz789"),
    ).toBeInTheDocument();

    await user.click(
      within(keyDialog).getByRole("checkbox", {
        name: /I have copied and stored this key securely — it cannot be retrieved again/i,
      }),
    );
    await user.click(within(keyDialog).getByRole("button", { name: "Done" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.queryByDisplayValue("ll_live_rotated_secret_xyz789")).not.toBeInTheDocument();
  });

  it("keeps 409 ERR_INVALID_STATE visible in Deactivate dialog for last active ADMIN and deactivates non-last reviewers cleanly", async () => {
    const user = userEvent.setup();
    renderAdminPage();

    expect(await screen.findByText("Asha Admin")).toBeInTheDocument();

    // Try deactivating the sole active ADMIN
    await user.click(screen.getByRole("button", { name: "Deactivate — Asha Admin" }));
    const adminDeactivateDialog = screen.getByRole("dialog", { name: /Deactivate Reviewer/i });
    await user.click(within(adminDeactivateDialog).getByRole("button", { name: "Confirm Deactivate" }));

    expect(
      await within(adminDeactivateDialog).findByText(
        /Cannot deactivate the last remaining active ADMIN reviewer\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: /Deactivate Reviewer/i })).toBeInTheDocument();

    await user.click(within(adminDeactivateDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Deactivate Vikram Underwriter cleanly
    await user.click(screen.getByRole("button", { name: "Deactivate — Vikram Underwriter" }));
    const uwDeactivateDialog = screen.getByRole("dialog", { name: /Deactivate Reviewer/i });
    await user.click(within(uwDeactivateDialog).getByRole("button", { name: "Confirm Deactivate" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      await screen.findByText(/Deactivated Vikram Underwriter — credential revoked immediately\./i),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Deactivate — Vikram Underwriter" }),
      ).toBeDisabled();
    });
  });

  it("surfaces 429 rate-limit error inside CreateReviewerDialog without losing typed input", async () => {
    forceCreateRateLimit = true;
    const user = userEvent.setup();
    renderAdminPage();

    expect(await screen.findByText("Asha Admin")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Provision Reviewer/i }));

    const dialog = screen.getByRole("dialog", { name: /Provision Reviewer/i });
    const nameInput = within(dialog).getByLabelText(/Display Name/i);
    await user.type(nameInput, "Rate Limited User");
    await user.click(within(dialog).getByRole("button", { name: "Create Reviewer" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      /Rate limit reached — slow down\./i,
    );
    expect(nameInput).toHaveValue("Rate Limited User");
  });
});
