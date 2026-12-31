import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import { ACTIVITY, CONTENT_NAV, NEWS_DRAFTS, OVERVIEW, PUBLISHING } from "../../lib/admin/routes.ts";

// Routes whose screens are not built yet. Each is replaced by its own page
// (backlog A24, A26, A27).

const LINK_CLASS = "font-medium text-accent-hover underline underline-offset-4";

function PendingPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="mt-8 max-w-prose">
        <InlineAlert tone="info" title="這個畫面尚未完成">
          {children}
        </InlineAlert>
      </div>
    </>
  );
}

export function OverviewPage() {
  return (
    <PendingPage title={OVERVIEW.label}>
      <p>之後會在這裡顯示待處理事項。目前可以使用：</p>
      <ul className="mt-2">
        {[NEWS_DRAFTS, ...CONTENT_NAV].map(({ to, label }) => (
          <li key={to}>
            <Link to={to} className={`inline-flex min-h-11 items-center md:min-h-8 ${LINK_CLASS}`}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </PendingPage>
  );
}

export function PublishingPage() {
  return (
    <PendingPage title={PUBLISHING.label}>
      待合併的變更請先到{" "}
      <a
        href="https://github.com/easonyang001/easonyang001.github.io/pulls"
        target="_blank"
        rel="noreferrer"
        className={LINK_CLASS}
      >
        GitHub Pull Requests
      </a>{" "}
      查看。
    </PendingPage>
  );
}

export function ActivityPage() {
  return <PendingPage title={ACTIVITY.label}>後台目前還沒有記錄操作，因此沒有資料可以顯示。</PendingPage>;
}
