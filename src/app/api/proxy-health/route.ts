import { NextResponse } from "next/server";

import { getFastApiBaseUrl } from "@/lib/server/backend";

export async function GET() {
  try {
    const res = await fetch(`${getFastApiBaseUrl()}/ready`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const text = await res.text();
    try {
      const json = JSON.parse(text) as unknown;
      return NextResponse.json(json, { status: res.status });
    } catch {
      return NextResponse.json(
        {
          status: "not_ready",
          database: "unreachable",
          storage: "unreachable",
          checkpointer: "uninitialized",
          version: "unknown",
        },
        { status: 503 },
      );
    }
  } catch {
    return NextResponse.json(
      {
        status: "not_ready",
        database: "unreachable",
        storage: "unreachable",
        checkpointer: "uninitialized",
        version: "unknown",
      },
      { status: 503 },
    );
  }
}
