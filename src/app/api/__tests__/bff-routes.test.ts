// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let cookieValue: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "ll_session" && cookieValue ? { value: cookieValue } : undefined,
  }),
}));

import { GET as devModeGet } from "@/app/api/auth/dev-mode/route";
import { POST as devLoginPost } from "@/app/api/auth/dev-login/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as sessionGet } from "@/app/api/auth/session/route";
import {
  DELETE as proxyDelete,
  GET as proxyGet,
  POST as proxyPost,
} from "@/app/api/proxy/[...path]/route";
import { SESSION_COOKIE_NAME, sealSession } from "@/lib/server/session";
import { ReviewerRole, type ReviewerView } from "@/lib/types";

const REVIEWER: ReviewerView = {
  id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
  display_name: "Intake Ops",
  email: "intake@lender.test",
  role: ReviewerRole.INTAKE,
  is_active: true,
  created_at: "2026-12-01T10:00:00Z",
  last_used_at: null,
  deactivated_at: null,
};

afterEach(() => {
  cookieValue = undefined;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("BFF Auth & Proxy routes", () => {
  it("logs in via /api/v1/auth/me, sets HttpOnly cookie, and omits apiKey from JSON", async () => {
    vi.stubEnv("FASTAPI_INTERNAL_URL", "http://backend.local:8000");
    vi.stubEnv("SESSION_SECRET", "test-secret-key-at-least-32-characters-long");

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(REVIEWER), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ api_key: "ll_secret_plaintext_key_12345" }),
      headers: { "Content-Type": "application/json" },
    });

    const res = await loginPost(req);
    const bodyText = await res.text();
    const json = JSON.parse(bodyText) as { reviewer: ReviewerView };

    expect(res.status).toBe(200);
    expect(json.reviewer.role).toBe(ReviewerRole.INTAKE);
    expect(bodyText).not.toContain("ll_secret_plaintext_key_12345");

    const cookie = res.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
    expect(cookie?.value).toBeTruthy();

    expect(fetchMock).toHaveBeenCalledWith(
      "http://backend.local:8000/api/v1/auth/me",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ "X-API-Key": "ll_secret_plaintext_key_12345" }),
      }),
    );
  });

  it("preserves backend 403 ERR_INVALID_API_KEY envelope on invalid login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: "ERR_INVALID_API_KEY", message: "Unknown key", request_id: "r1" },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ api_key: "ll_bad" }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await loginPost(req);
    const json = await res.json();
    expect(res.status).toBe(403);
    expect(json.error.code).toBe("ERR_INVALID_API_KEY");
  });

  it("session route returns reviewer without key and logout clears cookie", async () => {
    vi.stubEnv("SESSION_SECRET", "test-secret-key-at-least-32-characters-long");
    const anonRes = await sessionGet();
    expect(await anonRes.json()).toEqual({ authenticated: false, reviewer: null });

    cookieValue = sealSession({ apiKey: "ll_hidden", reviewer: REVIEWER });
    const authRes = await sessionGet();
    const authText = await authRes.text();
    expect(authText).not.toContain("ll_hidden");
    expect(JSON.parse(authText)).toEqual({ authenticated: true, reviewer: REVIEWER });

    const outRes = await logoutPost();
    expect(outRes.cookies.get(SESSION_COOKIE_NAME)?.maxAge).toBe(0);
  });

  it("proxy injects X-API-Key, rejects path traversal & unauth, and passes DELETE 204", async () => {
    vi.stubEnv("FASTAPI_INTERNAL_URL", "http://backend.local:8000");
    vi.stubEnv("SESSION_SECRET", "test-secret-key-at-least-32-characters-long");

    const unauthReq = new NextRequest("http://localhost:3000/api/proxy/applications");
    const unauthRes = await proxyGet(unauthReq, {
      params: Promise.resolve({ path: ["applications"] }),
    });
    expect(unauthRes.status).toBe(401);

    cookieValue = sealSession({ apiKey: "ll_proxy_key", reviewer: REVIEWER });

    const traversalReq = new NextRequest("http://localhost:3000/api/proxy/../secret");
    const traversalRes = await proxyGet(traversalReq, {
      params: Promise.resolve({ path: ["..", "secret"] }),
    });
    expect(traversalRes.status).toBe(400);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [], next_cursor: null }), {
          status: 200,
          headers: { "Content-Type": "application/json", "X-Request-ID": "req-99" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "ERR_INVALID_API_KEY", message: "Key rotated" },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const listReq = new NextRequest(
      "http://localhost:3000/api/proxy/applications?status=IN_REVIEW&limit=10",
    );
    const listRes = await proxyGet(listReq, {
      params: Promise.resolve({ path: ["applications"] }),
    });
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get("X-Request-ID")).toBe("req-99");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://backend.local:8000/api/v1/applications?status=IN_REVIEW&limit=10",
    );

    const delReq = new NextRequest(
      "http://localhost:3000/api/proxy/applications/a/submissions/b/files/c",
      { method: "DELETE" },
    );
    const delRes = await proxyDelete(delReq, {
      params: Promise.resolve({ path: ["applications", "a", "submissions", "b", "files", "c"] }),
    });
    expect(delRes.status).toBe(204);

    // Upstream 403 ERR_INVALID_API_KEY clears session cookie
    const postReq = new NextRequest("http://localhost:3000/api/proxy/applications", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "Content-Type": "application/json" },
    });
    const postRes = await proxyPost(postReq, {
      params: Promise.resolve({ path: ["applications"] }),
    });
    expect(postRes.status).toBe(403);
    expect(postRes.cookies.get(SESSION_COOKIE_NAME)?.maxAge).toBe(0);
  });

  it("reports dev-mode availability and seals dev-login HttpOnly cookie without exposing raw key", async () => {
    vi.stubEnv("FASTAPI_INTERNAL_URL", "http://backend.local:8000");
    vi.stubEnv("SESSION_SECRET", "test-secret-key-at-least-32-characters-long");

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ dev_quick_login: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              api_key: "ll_ephemeral_dev_secret_key_9999",
              reviewer: REVIEWER,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: { code: "ERR_NOT_FOUND", message: "Disabled", request_id: "r4" },
            }),
            { status: 404, headers: { "Content-Type": "application/json" } },
          ),
        ),
    );

    const modeRes = await devModeGet();
    expect(modeRes.status).toBe(200);
    expect(await modeRes.json()).toEqual({ enabled: true });

    const devReq = new NextRequest("http://localhost:3000/api/auth/dev-login", {
      method: "POST",
      body: JSON.stringify({ role: ReviewerRole.INTAKE }),
      headers: { "Content-Type": "application/json" },
    });
    const devRes = await devLoginPost(devReq);
    const bodyText = await devRes.text();
    expect(devRes.status).toBe(200);
    expect(bodyText).not.toContain("ll_ephemeral_dev_secret_key_9999");
    expect((JSON.parse(bodyText) as { reviewer: ReviewerView }).reviewer.role).toBe(
      ReviewerRole.INTAKE,
    );
    expect(devRes.cookies.get(SESSION_COOKIE_NAME)?.httpOnly).toBe(true);

    // Non-dev backend 404 is propagated cleanly
    const prodReq = new NextRequest("http://localhost:3000/api/auth/dev-login", {
      method: "POST",
      body: JSON.stringify({ role: ReviewerRole.UNDERWRITER }),
      headers: { "Content-Type": "application/json" },
    });
    const prodRes = await devLoginPost(prodReq);
    expect(prodRes.status).toBe(404);

    // Invalid role fails validation before contacting backend
    const badReq = new NextRequest("http://localhost:3000/api/auth/dev-login", {
      method: "POST",
      body: JSON.stringify({ role: "BORROWER" }),
      headers: { "Content-Type": "application/json" },
    });
    const badRes = await devLoginPost(badReq);
    expect(badRes.status).toBe(422);
  });
});
