import { env } from "cloudflare:workers";
import { authProvider } from "../lib/auth/provider";
import Brand from "./brand";
import DevLogin from "./dev-login";
import Workspace from "./workspace";

export const dynamic = "force-dynamic";

export default async function Home() {
  const signOutUrl = authProvider.signOutPath("/");
  if (await authProvider.resolveIdentity()) {
    return <Workspace signOutUrl={signOutUrl} />;
  }
  const devAuth = authProvider.isDevAuthEnabled();
  const founderEmail = env.FOUNDER_EMAIL || "founder@outliers.local";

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
          <p>Sign in to open your Outliers Club tracker.</p>
          <a
            className="button primary wide"
            href={authProvider.signInPath("/")}
            target="_top"
          >
            Sign in with ChatGPT
          </a>
          <small>Use the email address on your club invitation.</small>
          {devAuth && <DevLogin founderEmail={founderEmail} />}
        </div>
      </section>
    </main>
  );
}
