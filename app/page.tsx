import { authProvider } from "../lib/auth/provider";
import Brand from "./brand";
import DevLogin from "./dev-login";
import EmailLogin from "./email-login";
import Workspace from "./workspace";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const signOutUrl = authProvider.signOutPath("/");
  if (await authProvider.resolveIdentity()) {
    return <Workspace signOutUrl={signOutUrl} />;
  }

  const params = await searchParams;
  const authError =
    params.auth_error === "1"
      ? "Sign-in link expired or opened in a different browser. Request a new link or sign in with password."
      : params.auth_error || "";

  const devAuth = authProvider.isDevAuthEnabled();
  const supabaseConfigured = authProvider.isSupabaseConfigured();
  const founderEmail = process.env.FOUNDER_EMAIL || "founder@outliers.local";

  return (
    <main className="login">
      <div className="login-art">
        <Brand />
        <div className="art-title">
          <span className="eyebrow light">Outliers Club programme</span>
          <h1>
            Your club
            <br />
            workspace.
          </h1>
          <p>Brotherhood · Growth · Adventure</p>
        </div>
        <div className="fourbars">
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
      <section className="login-panel">
        <div className="login-copy">
          <span className="eyebrow">Community workspace</span>
          <h2>Welcome back.</h2>
          <p>Sign in with the email address on your club invitation.</p>
          <EmailLogin
            supabaseConfigured={supabaseConfigured}
            initialError={authError}
          />
          {devAuth && <DevLogin founderEmail={founderEmail} />}
        </div>
      </section>
    </main>
  );
}
