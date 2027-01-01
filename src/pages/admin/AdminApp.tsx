import { Outlet, Route, Routes, useLocation } from "react-router-dom";
import AdminShell from "../../components/admin/ui/AdminShell.tsx";
import Button from "../../components/admin/ui/Button.tsx";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import ReauthDialog from "../../components/admin/ui/ReauthDialog.tsx";
import UnsavedGuard from "../../components/admin/ui/UnsavedGuard.tsx";
import { adminPageTitle } from "../../lib/admin/routes.ts";
import { useAuth } from "../../lib/auth/useAuth.ts";
import { useSeo } from "../../lib/seo/useSeo.ts";
import ActivityPage from "./ActivityPage.tsx";
import AdminNotFoundPage from "./AdminNotFoundPage.tsx";
import type { AdminAuth, AdminSession } from "./adminSession.ts";
import ContentEditPage from "./ContentEditPage.tsx";
import ContentListPage from "./ContentListPage.tsx";
import LoginPage from "./LoginPage.tsx";
import NewsDraftReviewPage from "./NewsDraftReviewPage.tsx";
import NewsDraftsListPage from "./NewsDraftsListPage.tsx";
import { OverviewPage } from "./PendingPages.tsx";
import PublishingPage from "./PublishingPage.tsx";
import Redirect from "./Redirect.tsx";

function RequireAuth({ auth }: { auth: AdminAuth }) {
  const { pathname, search } = useLocation();
  if (!auth.token) {
    return <Redirect to="/admin/login" from={pathname + search} />;
  }
  return (
    <>
      <UnsavedGuard>
        <AdminShell token={auth.token} onLogout={auth.logout}>
          <Outlet context={{ token: auth.token } satisfies AdminSession} />
        </AdminShell>
      </UnsavedGuard>
      {auth.reauthRequired && (
        <ReauthDialog
          error={auth.error}
          onLogin={auth.login}
          onDismiss={auth.dismissReauth}
          onLeave={auth.abandonSession}
        />
      )}
    </>
  );
}

/** Everything under /admin, outside the public Layout. */
export default function AdminApp() {
  const { pathname } = useLocation();
  const auth = useAuth();
  // Set here, not per page, so no admin URL can miss the noindex.
  useSeo({ title: adminPageTitle(pathname), path: pathname, robots: "noindex, nofollow" });

  if (auth.status === "checking") {
    return (
      <main className="min-h-screen px-6 py-12">
        <p role="status" className="text-small text-text-secondary">
          正在確認登入狀態…
        </p>
      </main>
    );
  }

  if (auth.status === "unverified") {
    return (
      <main className="mx-auto min-h-screen w-full max-w-md px-6 py-12 md:py-24">
        <h1 className="text-h3 text-text-primary">無法確認登入狀態</h1>
        <div className="mt-8 space-y-6">
          <InlineAlert title={auth.error?.message}>你仍保持登入，連線恢復後按「重試」即可繼續。</InlineAlert>
          <Button autoFocus onClick={() => void auth.checkSession()}>
            重試
          </Button>
        </div>
      </main>
    );
  }

  return (
    <Routes>
      <Route path="login" element={<LoginPage auth={auth} />} />
      <Route element={<RequireAuth auth={auth} />}>
        <Route index element={<OverviewPage />} />
        <Route path="news-drafts" element={<NewsDraftsListPage />} />
        <Route path="news-drafts/:id" element={<NewsDraftReviewPage />} />
        <Route path="content/:type" element={<ContentListPage />} />
        <Route path="content/:type/new" element={<ContentEditPage />} />
        <Route path="content/:type/:id" element={<ContentEditPage />} />
        <Route path="publishing" element={<PublishingPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="*" element={<AdminNotFoundPage />} />
      </Route>
    </Routes>
  );
}
