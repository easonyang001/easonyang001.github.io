import { useLocation } from "react-router-dom";
import LoginForm from "../../components/admin/LoginForm.tsx";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import type { AdminAuth } from "./adminSession.ts";
import Redirect from "./Redirect.tsx";

export default function LoginPage({ auth }: { auth: AdminAuth }) {
  const { status, error, expired, login } = auth;
  const { state } = useLocation();

  // RequireAuth leaves the page that was asked for in the history state.
  if (status === "authenticated") {
    return <Redirect to={(state as { from?: string } | null)?.from ?? "/admin"} />;
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-6 py-12 md:py-24">
      <img src="/brand/logo.png" alt="Mrama Institute" className="h-16 w-auto" />
      <h1 className="mt-8 text-h3 text-text-primary">登入後台</h1>
      <div className="mt-8 space-y-6">
        {expired && !error && <InlineAlert tone="warning" title="工作階段已到期，請重新登入" />}
        <LoginForm error={error} onLogin={login} />
      </div>
    </main>
  );
}
