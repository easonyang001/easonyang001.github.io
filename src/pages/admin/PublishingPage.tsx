import { useEffect, useRef, useState, type ReactNode } from "react";
import Button from "../../components/admin/ui/Button.tsx";
import { FOCUS_RING } from "../../components/admin/ui/fieldContext.ts";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import { EmptyState, LoadingRows } from "../../components/admin/ui/ListStates.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import StatusBadge from "../../components/admin/ui/StatusBadge.tsx";
import { AdminApiError } from "../../lib/admin/apiClient.ts";
import {
  ACTIONS_URL,
  DEPLOY_RUNS_URL,
  PULLS_URL,
  describePull,
  formatAge,
  listOpenPulls,
  type OpenPull,
} from "../../lib/admin/publishing.ts";
import { CONTENT_TYPES } from "../../lib/admin/contentFields.ts";
import { PUBLISHING } from "../../lib/admin/routes.ts";
import { useAdminSession } from "./adminSession.ts";
import ContentSyncStatus from "./ContentSyncStatus.tsx";

const TIME_FORMAT = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Taipei",
  dateStyle: "short",
  timeStyle: "short",
});

const NEXT_STEPS = [
  {
    term: "每週 News、arXiv Digest",
    text: "每週自動開啟 PR，檢查通過後自動合併並部署，不需要操作。",
  },
  {
    term: "後台發布的 News",
    text: "核准新聞草稿或發布 News 後開啟 PR，檢查通過後自動合併並部署。同時有多個時，只合併最新的一個。會移除既有條目的 PR 不會自動合併，需要到 GitHub 合併。",
  },
  {
    term: "Projects、People、Publications",
    text: "需要有人到 GitHub 檢視並合併，合併後自動部署。",
  },
  {
    term: "未自動合併",
    text: "開啟超過 1 小時仍未合併，可能是檢查沒通過或與 main 衝突。請到該 PR 查看留言；沒有留言時查看 GitHub Actions 的執行紀錄。",
  },
];

function GitHubLink({ href, label, children }: { href: string; label?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className={`inline-flex min-h-11 items-center rounded-md text-small font-medium text-accent-hover transition-colors duration-150 hover:text-text-primary md:min-h-9 ${FOCUS_RING}`}
    >
      {children}
    </a>
  );
}

function PullRow({ pull, now }: { pull: OpenPull; now: number }) {
  const { kind, status } = describePull(pull, now);
  return (
    <li className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_9rem_auto] md:items-center">
      <div className="min-w-0">
        <p className="break-words text-body text-text-primary">{pull.title}</p>
        <p className="mt-1 text-small text-text-secondary">
          <span className="font-mono">#{pull.number}</span> · {kind} ·{" "}
          <time dateTime={pull.createdAt} title={TIME_FORMAT.format(new Date(pull.createdAt))}>
            {formatAge(pull.createdAt, now)}開啟
          </time>
        </p>
      </div>
      <div className="flex items-center justify-between gap-4 md:contents">
        <span>
          <StatusBadge status={status} />
        </span>
        <GitHubLink href={pull.url} label={`在 GitHub 檢視 #${pull.number} ${pull.title}`}>
          在 GitHub 檢視
        </GitHubLink>
      </div>
    </li>
  );
}

export default function PublishingPage() {
  const { token } = useAdminSession();
  /** Ages are relative to when the list was fetched: it does not refresh itself. */
  const [result, setResult] = useState<{ pulls: OpenPull[]; loadedAt: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [syncReload, setSyncReload] = useState(0);
  const summary = useRef<HTMLParagraphElement>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const pulls = await listOpenPulls(token);
      setResult({ pulls, loadedAt: Date.now() });
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // Not keyed on token: a re-login must not load the page again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let summaryText = "";
  if (loading) summaryText = "載入中…";
  else if (result) {
    summaryText = `${result.pulls.length} 個待合併 · 更新於 ${TIME_FORMAT.format(result.loadedAt)}`;
  }

  return (
    <>
      <PageHeader title={PUBLISHING.label} description="內容變更會先開啟 Pull Request（PR），合併到 main 並部署後才會上線。" />

      <section aria-labelledby="open-pulls" className="mt-8">
        <div className="flex items-center justify-between gap-4">
          <h2 id="open-pulls" className="text-h4 text-text-primary">
            待合併的 PR
          </h2>
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => {
              // The button is disabled while loading, which would drop focus.
              summary.current?.focus();
              setSyncReload((n) => n + 1);
              void load();
            }}
          >
            重新整理
          </Button>
        </div>
        <div className="mt-2 space-y-4">
          <p ref={summary} role="status" tabIndex={-1} className="min-h-5 text-small text-text-secondary outline-none">
            {summaryText}
          </p>
          {loadError !== null && (
            <InlineAlert title={result ? "無法更新，以下可能不是最新狀態" : "無法載入待合併的 PR"}>
              <p>{loadError instanceof AdminApiError ? loadError.summary : String(loadError)}</p>
              <GitHubLink href={PULLS_URL}>直接到 GitHub 查看</GitHubLink>
            </InlineAlert>
          )}
          {!result && loading && <LoadingRows rows={3} />}
          {result?.pulls.length === 0 && <EmptyState message="沒有待合併的 PR" />}
          {result && result.pulls.length > 0 && (
            <ul className="divide-y divide-border border-y border-border">
              {result.pulls.map((pull) => (
                <PullRow key={pull.number} pull={pull} now={result.loadedAt} />
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="content-sync" className="mt-12">
        <h2 id="content-sync" className="text-h4 text-text-primary">
          與網站的同步狀態
        </h2>
        <p className="mt-2 max-w-prose text-small text-text-secondary">
          比對後台已發布的內容與網站。送出會把該類型的所有變更放進同一個 PR。
        </p>
        <div className="mt-4">
          <ContentSyncStatus configs={CONTENT_TYPES} reloadKey={syncReload} showNames onSubmitted={() => void load()} />
        </div>
      </section>

      <section aria-labelledby="next-steps" className="mt-12 max-w-prose">
        <h2 id="next-steps" className="text-h4 text-text-primary">
          接下來會發生什麼
        </h2>
        <dl className="mt-4 space-y-4 text-small">
          {NEXT_STEPS.map(({ term, text }) => (
            <div key={term}>
              <dt className="font-medium text-text-primary">{term}</dt>
              <dd className="mt-1 text-text-secondary">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="deploy-status" className="mt-12 max-w-prose">
        <h2 id="deploy-status" className="text-h4 text-text-primary">
          部署狀態
        </h2>
        <p className="mt-2 text-small text-text-secondary">
          後台不會顯示部署結果。合併後若網站沒有更新，請到 GitHub Actions 查看。
        </p>
        <div className="mt-2 flex flex-wrap gap-x-6">
          <GitHubLink href={DEPLOY_RUNS_URL}>查看部署紀錄</GitHubLink>
          <GitHubLink href={ACTIONS_URL}>所有 GitHub Actions</GitHubLink>
        </div>
      </section>
    </>
  );
}
