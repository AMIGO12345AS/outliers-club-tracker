import { getPostgresDb } from "../../../../lib/db/postgres";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  let body: { email?: string };
  try {
    body = (await request.json()) as { email?: string };
  } catch {
    return Response.json(
      { allowed: false, error: "Invalid request." },
      { status: 400, headers },
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json(
      { allowed: false, error: "Enter a valid email address." },
      { status: 400, headers },
    );
  }

  const founderEmail = process.env.FOUNDER_EMAIL?.trim().toLowerCase();
  if (founderEmail && email === founderEmail) {
    return Response.json({ allowed: true }, { headers });
  }

  try {
    const db = getPostgresDb();
    const row = await db
      .prepare("SELECT enabled FROM people WHERE email=?")
      .bind(email)
      .first<{ enabled: number }>();

    if (!row || Number(row.enabled) !== 1) {
      return Response.json(
        {
          allowed: false,
          error:
            "This email has no active invitation. Ask the Outliers Club founder to invite you first.",
        },
        { status: 403, headers },
      );
    }

    return Response.json({ allowed: true }, { headers });
  } catch (error) {
    console.error(
      "Invite check failed",
      error instanceof Error ? error.message : "Unexpected error",
    );
    return Response.json(
      { allowed: false, error: "Unable to verify invitation. Please retry." },
      { status: 500, headers },
    );
  }
}
