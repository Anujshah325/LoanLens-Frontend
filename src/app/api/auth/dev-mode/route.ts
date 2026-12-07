import { NextResponse } from "next/server";

import { getFastApiBaseUrl } from "@/lib/server/backend";

export async function GET() {
  try {
    const res = await fetch(`${getFastApiBaseUrl()}/api/v1/auth/dev-mode`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json({ enabled: false }, { status: 200 });
    }
    const payload = (await res.json()) as { dev_quick_login?: unknown };
    return NextResponse.json({ enabled: payload?.dev_quick_login === true }, { status: 200 });
  } catch {
    return NextResponse.json({ enabled: false }, { status: 200 });
  }
}
