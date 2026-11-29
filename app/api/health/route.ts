import { NextResponse } from "next/server";
import { getPostgresDb } from "../../../lib/db/postgres";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getPostgresDb();
    await db.prepare("SELECT 1 AS ok").bind().first<{ ok: number }>();
    return NextResponse.json(
      { status: "ok", db: "connected" },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch {
    return NextResponse.json(
      { status: "degraded", db: "unavailable" },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
