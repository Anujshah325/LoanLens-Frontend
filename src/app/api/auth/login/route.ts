import { NextResponse, type NextRequest } from "next/server";

import { getFastApiBaseUrl, jsonErrorEnvelope } from "@/lib/server/backend";
import { attachSessionCookie } from "@/lib/server/session";
import type { ReviewerView } from "@/lib/types";

export async function POST(req: NextRequest) {
  let apiKey = "";
  try {
    const body = (await req.json()) as { api_key?: unknown };
    if (typeof body.api_key !== "string" || !body.api_key.trim()) {
      return jsonErrorEnvelope(422, "ERR_VALIDATION", "API key is required.", {
        field: "api_key",
      });
    }
    apiKey = body.api_key.trim();
  } catch {
    return jsonErrorEnvelope(422, "ERR_VALIDATION", "Invalid login request payload.");
  }

  const upstreamUrl = `${getFastApiBaseUrl()}/api/v1/auth/me`;
  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(upstreamUrl, {
      method: "GET",
      headers: {
        "X-API-Key": apiKey,
        Accept: "application/json",
      },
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
      "ERR_INVALID_API_KEY",
      "Authentication failed against LoanLens API.",
    );
  }

  const reviewer = (await upstreamRes.json()) as ReviewerView;
  if (!reviewer || typeof reviewer.id !== "string" || typeof reviewer.role !== "string") {
    return jsonErrorEnvelope(
      502,
      "ERR_BACKEND_UNREACHABLE",
      "Unexpected response from /api/v1/auth/me.",
    );
  }

  const response = NextResponse.json({ reviewer }, { status: 200 });
  attachSessionCookie(response, { apiKey, reviewer });
  return response;
}
