"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DevLogin({
  founderEmail,
}: {
  founderEmail: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState(founderEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signInAs(targetEmail: string, name?: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/dev-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, name }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Dev sign-in failed.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dev sign-in failed.");
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        marginTop: "1.5rem",
        paddingTop: "1.25rem",
        borderTop: "1px solid rgba(255,255,255,0.12)",
      }}
    >
      <span className="eyebrow">Local dev sign-in</span>
      <p style={{ margin: "0.35rem 0 0.75rem", fontSize: "0.85rem", opacity: 0.8 }}>
        Test all 4 roles locally (disabled in production).
      </p>
      <button
        type="button"
        className="button wide"
        disabled={busy}
        onClick={() => signInAs(founderEmail, "Founder")}
        style={{ marginBottom: "0.75rem" }}
      >
        Sign in as Founder ({founderEmail})
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          signInAs(email);
        }}
        style={{ display: "flex", gap: "0.5rem" }}
      >
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Invited member or staff email"
          required
          style={{ flex: 1 }}
        />
        <button type="submit" className="button" disabled={busy}>
          Go
        </button>
      </form>
      {error && (
        <p role="alert" style={{ color: "#f87171", marginTop: "0.5rem", fontSize: "0.85rem" }}>
          {error}
        </p>
      )}
    </div>
  );
}
