import { NextResponse } from "next/server";
import { DEV_AUTH_COOKIE } from "../../../../lib/auth/provider";
import { createSupabaseServerClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  const { origin } = new URL(request.url);
  const response = NextResponse.redirect(`${origin}/`);
  response.cookies.set(DEV_AUTH_COOKIE, "", {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 0,
  });
  return response;
}
