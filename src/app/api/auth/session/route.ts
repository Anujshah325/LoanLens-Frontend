import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/server/session";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ authenticated: false, reviewer: null }, { status: 200 });
  }
  // Return only non-sensitive reviewer metadata — never apiKey (FR-13).
  return NextResponse.json(
    {
      authenticated: true,
      reviewer: session.reviewer,
    },
    { status: 200 },
  );
}
