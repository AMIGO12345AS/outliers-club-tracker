import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import {
  chatGPTSignInPath,
  chatGPTSignOutPath,
  getChatGPTUser,
} from "../../app/chatgpt-auth";

export const DEV_AUTH_COOKIE = "outliers_dev_user";

export type AuthIdentity = {
  userId: string;
  email: string;
  displayName: string;
  fullName: string | null;
  provider: "gateway" | "dev-cookie" | "oauth" | "magic-link";
};

export interface AuthProvider {
  isDevAuthEnabled(): boolean;
  resolveIdentity(): Promise<AuthIdentity | null>;
  signInPath(returnTo?: string): string;
  signOutPath(returnTo?: string): string;
}

export function isDevAuthEnabled(): boolean {
  return env.DEV_AUTH_BYPASS === "true";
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

const gatewayAuthProvider: AuthProvider = {
  isDevAuthEnabled,
  async resolveIdentity() {
    const devUser = await resolveDevCookieUser();
    if (devUser) return devUser;

    const user = await getChatGPTUser();
    if (!user) return null;
    return {
      ...user,
      provider: "gateway",
    };
  },
  signInPath(returnTo = "/") {
    return chatGPTSignInPath(returnTo);
  },
  signOutPath(returnTo = "/") {
    if (isDevAuthEnabled()) {
      return "/api/dev-auth?signout=1";
    }
    return chatGPTSignOutPath(returnTo);
  },
};

/**
 * Active authentication provider boundary.
 * Swap this single adapter when connecting Better Auth, Google OAuth,
 * Clerk, or Magic Link authentication in production.
 */
export const authProvider: AuthProvider = gatewayAuthProvider;
