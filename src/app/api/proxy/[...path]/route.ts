import { NextResponse, type NextRequest } from "next/server";

import { getFastApiBaseUrl, jsonErrorEnvelope } from "@/lib/server/backend";
import { clearSessionCookie, getServerSession } from "@/lib/server/session";
import { isErrorEnvelope } from "@/lib/errors";

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

const METHODS_WITH_BODY = new Set(["POST", "PATCH", "PUT"]);

function sanitizeProxySegments(segments: string[]): string | null {
  if (!segments.length) {
    return null;
  }
  for (const seg of segments) {
    if (!seg || seg === "." || seg === ".." || seg.includes("\\") || seg.includes("://")) {
      return null;
    }
  }
  return segments.map((s) => encodeURIComponent(decodeURIComponent(s))).join("/");
}

async function handleProxy(req: NextRequest, context: RouteContext) {
  const session = await getServerSession();
  if (!session) {
    return jsonErrorEnvelope(
      401,
      "ERR_UNAUTHENTICATED",
      "Authentication required. Sign in with your LoanLens API key.",
    );
  }

  const { path } = await context.params;
  const safePath = sanitizeProxySegments(path);
  if (!safePath) {
    return jsonErrorEnvelope(400, "ERR_VALIDATION", "Invalid proxy target path.");
  }

  const upstreamUrl = `${getFastApiBaseUrl()}/api/v1/${safePath}${req.nextUrl.search}`;

  const forwardHeaders = new Headers();
  forwardHeaders.set("X-API-Key", session.apiKey);

  const accept = req.headers.get("accept");
  if (accept) {
    forwardHeaders.set("Accept", accept);
  }
  const contentType = req.headers.get("content-type");
  if (contentType) {
    forwardHeaders.set("Content-Type", contentType);
  }
  const reqId = req.headers.get("x-request-id");
  if (reqId) {
    forwardHeaders.set("X-Request-ID", reqId);
  }

  const bodyBytes = METHODS_WITH_BODY.has(req.method) ? await req.arrayBuffer() : undefined;

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(upstreamUrl, {
      method: req.method,
      headers: forwardHeaders,
      body: bodyBytes && bodyBytes.byteLength > 0 ? bodyBytes : undefined,
      cache: "no-store",
    });
  } catch {
    return jsonErrorEnvelope(
      502,
      "ERR_BACKEND_UNREACHABLE",
      "Could not reach LoanLens API server.",
    );
  }

  const outHeaders = new Headers();
  const resContentType = upstreamRes.headers.get("content-type");
  if (resContentType) {
    outHeaders.set("Content-Type", resContentType);
  }
  const resReqId = upstreamRes.headers.get("x-request-id");
  if (resReqId) {
    outHeaders.set("X-Request-ID", resReqId);
  }

  if (upstreamRes.status === 204) {
    return new NextResponse(null, { status: 204, headers: outHeaders });
  }

  const rawText = await upstreamRes.text();
  let parsedJson: unknown = null;
  if (resContentType?.includes("application/json") && rawText) {
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      parsedJson = null;
    }
  }

  const response =
    parsedJson !== null
      ? NextResponse.json(parsedJson, { status: upstreamRes.status, headers: outHeaders })
      : new NextResponse(rawText, { status: upstreamRes.status, headers: outHeaders });

  const invalidKey =
    upstreamRes.status === 401 ||
    (upstreamRes.status === 403 &&
      isErrorEnvelope(parsedJson) &&
      parsedJson.error.code === "ERR_INVALID_API_KEY");
  if (invalidKey) {
    clearSessionCookie(response);
  }

  return response;
}

export async function GET(req: NextRequest, ctx: RouteContext) {
  return handleProxy(req, ctx);
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  return handleProxy(req, ctx);
}

export async function PATCH(req: NextRequest, ctx: RouteContext) {
  return handleProxy(req, ctx);
}

export async function DELETE(req: NextRequest, ctx: RouteContext) {
  return handleProxy(req, ctx);
}
