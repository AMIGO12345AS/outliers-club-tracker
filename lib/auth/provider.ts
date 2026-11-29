import { cookies } from "next/headers";
import { createSupabaseServerClient } from "../supabase/server";

export const DEV_AUTH_COOKIE = "outliers_dev_user";

export type AuthIdentity = {
  userId: string;
  email: string;
  displayName: string;
  fullName: string | null;
  provider: "supabase" | "dev-cookie";
};

export interface AuthProvider {
  isDevAuthEnabled(): boolean;
  isSupabaseConfigured(): boolean;
  resolveIdentity(): Promise<AuthIdentity | null>;
  signInPath(returnTo?: string): string;
  signOutPath(returnTo?: string): string;
}

export function isDevAuthEnabled(): boolean {
  return process.env.DEV_AUTH_BYPASS === "true";
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

async function resolveDevCookieUser(): Promise<AuthIdentity | null> {
  if (!isDevAuthEnabled()) return null;
  const store = await cookies();
  const raw = store.get(DEV_AUTH_COOKIE)?.value;
  if (!raw) return null;

  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as {
      userId?: string;
      email?: string;
      fullName?: string | null;
    };
    if (!parsed.userId || !parsed.email) return null;
    const fullName = parsed.fullName ?? null;
    return {
      userId: parsed.userId,
      email: parsed.email,
      displayName: fullName ?? parsed.email,
      fullName,
      provider: "dev-cookie",
    };
  } catch {
    return null;
  }
}

async function resolveSupabaseUser(): Promise<AuthIdentity | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user || !data.user.email) return null;

  const fullName =
    typeof data.user.user_metadata?.full_name === "string" &&
    data.user.user_metadata.full_name.trim()
      ? data.user.user_metadata.full_name.trim()
      : null;

  return {
    userId: data.user.id,
    email: data.user.email,
    displayName: fullName ?? data.user.email,
    fullName,
    provider: "supabase",
  };
}

export const authProvider: AuthProvider = {
  isDevAuthEnabled,
  isSupabaseConfigured,
  async resolveIdentity() {
    const devUser = await resolveDevCookieUser();
    if (devUser) return devUser;
    return resolveSupabaseUser();
  },
  signInPath() {
    return "/";
  },
  signOutPath() {
    return "/api/auth/signout";
  },
};
