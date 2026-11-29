import {
  chatGPTSignInPath,
  chatGPTSignOutPath,
  getChatGPTUser,
} from "../../app/chatgpt-auth";

export type AuthIdentity = {
  userId: string;
  email: string;
  displayName: string;
  fullName: string | null;
  provider: "gateway" | "oauth" | "magic-link";
};

export interface AuthProvider {
  resolveIdentity(): Promise<AuthIdentity | null>;
  signInPath(returnTo?: string): string;
  signOutPath(returnTo?: string): string;
}

const gatewayAuthProvider: AuthProvider = {
  async resolveIdentity() {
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
    return chatGPTSignOutPath(returnTo);
  },
};

/**
 * Active authentication provider boundary.
 * Swap this single adapter when connecting Better Auth, Google OAuth,
 * Clerk, or Magic Link authentication in production.
 */
export const authProvider: AuthProvider = gatewayAuthProvider;
