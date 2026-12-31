import { useState } from "react";
import { useLocation } from "react-router-dom";
import type { AdminAuth } from "./adminSession.ts";
import Redirect from "./Redirect.tsx";

export default function LoginPage({ auth }: { auth: AdminAuth }) {
  const { status, error, login } = auth;
  const { state } = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // RequireAuth leaves the page that was asked for in the history state.
  if (status === "authenticated") {
    return <Redirect to={(state as { from?: string } | null)?.from ?? "/admin"} />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await login(username, password);
    setSubmitting(false);
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-6 py-12 md:py-24">
      <img src="/brand/logo.png" alt="Mrama Institute" className="h-16 w-auto" />
      <h1 className="mt-8 text-h3 text-text-primary">Sign In</h1>
      <p className="mt-4 text-small text-text-secondary">
        This area is restricted. Sign in with an admin account to continue.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <div>
          <label className="mb-2 block font-mono text-mono-label uppercase text-text-muted">
            Username
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            className="w-full rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
          />
        </div>
        <div>
          <label className="mb-2 block font-mono text-mono-label uppercase text-text-muted">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="w-full rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
          />
        </div>
        {error && <p className="text-small text-text-secondary">Error: {error}</p>}
        <button
          type="submit"
          disabled={!username || !password || submitting}
          className="rounded-md bg-accent-strong px-6 py-3 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {submitting ? "Signing in…" : "Sign In"}
        </button>
      </form>
    </main>
  );
}
