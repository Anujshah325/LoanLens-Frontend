import { NextResponse, type NextRequest } from "next/server";

import { getFastApiBaseUrl, jsonErrorEnvelope } from "@/lib/server/backend";
import { attachSessionCookie } from "@/lib/server/session";
import { ReviewerRole, type ReviewerView } from "@/lib/types";

const ALLOWED_DEV_ROLES = new Set<string>([
  ReviewerRole.INTAKE,
  ReviewerRole.UNDERWRITER,
  ReviewerRole.ADMIN,
]);

export async function POST(req: NextRequest) {
  let role = "";
  try {
    const body = (await req.json()) as { role?: unknown };
    if (typeof body.role !== "string" || !ALLOWED_DEV_ROLES.has(body.role)) {
      return jsonErrorEnvelope(422, "ERR_VALIDATION", "Valid operator role is required.", {
        field: "role",
      });
    }
    role = body.role;
  } catch {
    return jsonErrorEnvelope(422, "ERR_VALIDATION", "Invalid dev-login request payload.");
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(`${getFastApiBaseUrl()}/api/v1/auth/dev-login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ role }),
      cache: "no-store",
    });
  } catch {
    return jsonErrorEnvelope(
      502,
      "ERR_BACKEND_UNREACHABLE",
      "Could not reach LoanLens API server. Check FASTAPI_INTERNAL_URL.",
    );
  }

  const contentType = upstreamRes.headers.get("content-type") ?? "";
  if (!upstreamRes.ok) {
    if (contentType.includes("application/json")) {
      const errBody = await upstreamRes.json();
      return NextResponse.json(errBody, { status: upstreamRes.status });
    }
    return jsonErrorEnvelope(
      upstreamRes.status,
      "ERR_DEV_LOGIN_UNAVAILABLE",
      "Dev quick-login is unavailable on the backend server.",
    );
  }

  const data = (await upstreamRes.json()) as { api_key?: unknown; reviewer?: ReviewerView };
  const apiKey = typeof data.api_key === "string" ? data.api_key.trim() : "";
  const reviewer = data.reviewer;
  if (!apiKey || !reviewer || typeof reviewer.id !== "string" || typeof reviewer.role !== "string") {
    return jsonErrorEnvelope(
      502,
      "ERR_BACKEND_UNREACHABLE",
      "Unexpected response from /api/v1/auth/dev-login.",
    );
  }

  // Seal raw key inside HttpOnly cookie and return only public reviewer metadata.
  const response = NextResponse.json({ reviewer }, { status: 200 });
  attachSessionCookie(response, { apiKey, reviewer });
  return response;
}
