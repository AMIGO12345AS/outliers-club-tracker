"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "../lib/supabase/client";

export default function EmailLogin({
  supabaseConfigured,
  initialError = "",
}: {
  supabaseConfigured: boolean;
  initialError?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"magic" | "password" | "signup">("magic");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(initialError);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabaseConfigured) {
      setError("Supabase Auth is not configured in environment variables yet.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const supabase = createSupabaseBrowserClient();
      const trimmedEmail = email.trim().toLowerCase();

      // Verify invite-only access on the server BEFORE sending any email or creating an auth user.
      const inviteRes = await fetch("/api/auth/check-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const inviteData = (await inviteRes.json()) as {
        allowed?: boolean;
        error?: string;
      };
      if (!inviteRes.ok || !inviteData.allowed) {
        throw new Error(
          inviteData.error ||
            "This email has no active invitation. Ask the club founder to invite you first.",
        );
      }

      if (mode === "magic") {
        if (otpSent && otpCode.trim()) {
          const { error: verifyError } = await supabase.auth.verifyOtp({
            email: trimmedEmail,
            token: otpCode.trim(),
            type: "email",
          });
          if (verifyError) throw verifyError;
          router.refresh();
          return;
        }
        const redirectTo = `${window.location.origin}/auth/callback`;
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: trimmedEmail,
          options: { emailRedirectTo: redirectTo },
        });
        if (otpError) throw otpError;
        setOtpSent(true);
        setMessage(
          "Check your email! Open the sign-in link in this same browser, or enter the 6-digit code below.",
        );
      } else if (mode === "password") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) throw signInError;
        router.refresh();
      } else {
        const redirectTo = `${window.location.origin}/auth/callback`;
        const { error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: fullName.trim() ? { full_name: fullName.trim() } : undefined,
          },
        });
        if (signUpError) throw signUpError;
        setMessage(
          "Account created! Check your email to confirm your address, then sign in.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div
        className="tabs"
        style={{ marginBottom: "1rem" }}
        role="tablist"
        aria-label="Sign in method"
      >
        <button
          type="button"
          aria-pressed={mode === "magic"}
          onClick={() => {
            setMode("magic");
            setOtpSent(false);
            setOtpCode("");
            setError("");
            setMessage("");
          }}
        >
          Email link
        </button>
        <button
          type="button"
          aria-pressed={mode === "password"}
          onClick={() => {
            setMode("password");
            setError("");
            setMessage("");
          }}
        >
          Password
        </button>
        <button
          type="button"
          aria-pressed={mode === "signup"}
          onClick={() => {
            setMode("signup");
            setError("");
            setMessage("");
          }}
        >
          First time
        </button>
      </div>

      <form onSubmit={handleSubmit} className="form-grid">
        {mode === "signup" && (
          <label className="field">
            <span>Full name</span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              required
            />
          </label>
        )}

        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />
        </label>

        {mode === "magic" && otpSent && (
          <label className="field">
            <span>6-digit email code (optional)</span>
            <input
              type="text"
              inputMode="numeric"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="123456"
              autoComplete="one-time-code"
            />
          </label>
        )}

        {mode !== "magic" && (
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              minLength={6}
              required
            />
          </label>
        )}

        <button
          type="submit"
          className="button primary wide"
          disabled={busy || !supabaseConfigured}
        >
          {busy
            ? "Please wait…"
            : mode === "magic"
              ? otpSent && otpCode.trim()
                ? "Verify code & sign in"
                : otpSent
                  ? "Resend sign-in link"
                  : "Send sign-in link"
              : mode === "password"
                ? "Sign in"
                : "Create account"}
        </button>
      </form>

      {message && (
        <p role="status" className="notice" style={{ marginTop: "0.75rem" }}>
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="notice error" style={{ marginTop: "0.75rem" }}>
          {error}
        </p>
      )}
    </div>
  );
}
