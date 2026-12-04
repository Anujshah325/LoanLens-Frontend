import "server-only";

import { NextResponse } from "next/server";

export function getFastApiBaseUrl(): string {
  const raw = process.env.FASTAPI_INTERNAL_URL?.trim() || "http://127.0.0.1:8000";
  return raw.replace(/\/+$/, "");
}

export function jsonErrorEnvelope(
  status: number,
  code: string,
  message: string,
  details: Record<string, unknown> = {},
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        request_id: "bff",
        details,
      },
    },
    { status },
  );
}
