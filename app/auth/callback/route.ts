import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "../../../lib/supabase/server";

export const dynamic = "force-dynamic";

function friendlyAuthError(raw: string): string {
  if (/code verifier|code challenge/i.test(raw)) {
    return "This sign-in link was superseded by a newer link or opened in a different browser. Open the newest email in the same browser, enter the 6-digit code, or sign in with Password.";
  }
  if (/expired|invalid/i.test(raw)) {
    return "This sign-in link has expired or was already used. Request a fresh one.";
  }
  return raw;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const errorDescription = searchParams.get("error_description");
  const next = searchParams.get("next");
  const safeNext =
    next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

  if (errorDescription) {
    console.error("Supabase auth callback error param:", errorDescription);
    return NextResponse.redirect(
      `${origin}/?auth_error=${encodeURIComponent(friendlyAuthError(errorDescription))}`,
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(
      `${origin}/?auth_error=${encodeURIComponent("Supabase is not configured.")}`,
    );
  }

  // Prefer token_hash OTP verification (works across any browser/device/incognito without PKCE).
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
    console.error("Supabase verifyOtp failed:", error.message);
    return NextResponse.redirect(
      `${origin}/?auth_error=${encodeURIComponent(friendlyAuthError(error.message))}`,
    );
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
    console.error("Supabase exchangeCodeForSession failed:", error.message);
    return NextResponse.redirect(
      `${origin}/?auth_error=${encodeURIComponent(friendlyAuthError(error.message))}`,
    );
  }

  console.error("Supabase auth callback missing code and token_hash");
  return NextResponse.redirect(
    `${origin}/?auth_error=${encodeURIComponent("Invalid or expired sign-in link. Please request a new one.")}`,
  );
}
