import { DEV_AUTH_COOKIE, isDevAuthEnabled } from "../../../lib/auth/provider";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isDevAuthEnabled()) {
    return new Response("Not Found", { status: 404 });
  }
  const url = new URL(req.url);
  if (url.searchParams.get("signout") === "1") {
    return new Response(null, {
      status: 302,
      headers: {
        Location: "/",
        "Set-Cookie": `${DEV_AUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
      },
    });
  }
  return Response.json({ devAuth: true });
}

export async function POST(req: Request) {
  if (!isDevAuthEnabled()) {
    return new Response("Not Found", { status: 404 });
  }

  let body: { email?: string; name?: string; signOut?: boolean };
  try {
    body = (await req.json()) as {
      email?: string;
      name?: string;
      signOut?: boolean;
    };
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  if (body.signOut) {
    return Response.json(
      { ok: true },
      {
        headers: {
          "Set-Cookie": `${DEV_AUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
        },
      },
    );
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const fullName =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim().slice(0, 80)
      : email.split("@")[0];

  const payload = encodeURIComponent(
    JSON.stringify({
      userId: `dev:${email}`,
      email,
      fullName,
    }),
  );

  return Response.json(
    { ok: true, email },
    {
      headers: {
        "Set-Cookie": `${DEV_AUTH_COOKIE}=${payload}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`,
      },
    },
  );
}
