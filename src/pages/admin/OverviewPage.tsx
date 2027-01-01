import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import Button from "../../components/admin/ui/Button.tsx";
import { FOCUS_RING } from "../../components/admin/ui/fieldContext.ts";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import { EmptyState, LoadingRows } from "../../components/admin/ui/ListStates.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import StatusBadge from "../../components/admin/ui/StatusBadge.tsx";
import { AdminApiError } from "../../lib/admin/apiClient.ts";
import { listAuditEntries } from "../../lib/admin/audit.ts";
import { listNewsDrafts, type NewsDraftListItem } from "../../lib/admin/newsDrafts.ts";
import {
  DEPLOY_RUNS_URL,
  describePull,
  formatAge,
  getContentSync,
  listOpenPulls,
  type ContentSync,
  type OpenPull,
  type PullStatus,
} from "../../lib/admin/publishing.ts";
import { ACTIVITY, CONTENT_NAV, NEWS_DRAFTS, OVERVIEW, PUBLISHING } from "../../lib/admin/routes.ts";
import { EntryRow } from "./ActivityPage.tsx";
import { useAdminSession } from "./adminSession.ts";

/** Longer lists are cut here; their own screen has the rest. */
const MAX_ROWS = 5;

// sv-SE formats as YYYY-MM-DD.
const DATE_FORMAT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" });

const LINK_CLASS = `inline-flex min-h-11 items-center rounded-md text-small font-medium text-accent-hover transition-colors duration-150 hover:text-text-primary md:min-h-9 ${FOCUS_RING}`;

const errorText = (error: unknown) => (error instanceof AdminApiError ? error.summary : String(error));

interface Resource<T> {
  result: { data: T; loadedAt: number } | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

/** Loads on mount. Each request has its own state, so one failing leaves the others alone. */
function useResource<T>(fetchData: (token: string) => Promise<T>): Resource<T> {
  const { token } = useAdminSession();
  const [state, setState] = useState<Omit<Resource<T>, "reload">>({ result: null, error: null, loading: true });

  const load = async () => {
    setState({ result: null, error: null, loading: true });
    try {
      const data = await fetchData(token);
      setState({ result: { data, loadedAt: Date.now() }, error: null, loading: false });
    } catch (error) {
      setState({ result: null, error, loading: false });
    }
  };

  useEffect(() => {
    void load();
    // Not keyed on token: a re-login must not load the page again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { ...state, reload: () => void load() };
}

interface PanelProps {
  id: string;
  title: string;
  loading: boolean;
  /** Announced when loading ends. */
  summary?: string;
  errors: { title: string; error: unknown }[];
  onRetry: () => void;
  link?: { to: string; label: string };
  children: ReactNode;
}

function Panel({ id, title, loading, summary = "", errors, onRetry, link, children }: PanelProps) {
  const status = useRef<HTMLParagraphElement>(null);
  return (
    <section aria-labelledby={id} className="mt-12 first-of-type:mt-8">
      <div className="flex min-h-11 items-center justify-between gap-4 md:min-h-9">
        <h2 id={id} className="text-h4 text-text-primary">
          {title}
        </h2>
        {link && (
          <Link to={link.to} className={LINK_CLASS}>
            {link.label}
          </Link>
        )}
      </div>
      <p ref={status} role="status" tabIndex={-1} className="min-h-5 text-small text-text-secondary outline-none">
        {loading ? "載入中…" : summary}
      </p>
      <div className="mt-2 space-y-4">
        {errors.length > 0 && (
          <>
            {errors.map((item) => (
              <InlineAlert key={item.title} title={item.title}>
                <p>{errorText(item.error)}</p>
              </InlineAlert>
            ))}
            <Button
              variant="secondary"
              aria-label={`重試：${title}`}
              onClick={() => {
                // This button goes away while loading.
                status.current?.focus();
                onRetry();
              }}
            >
              重試
            </Button>
          </>
        )}
        {children}
      </div>
    </section>
  );
}

interface TaskRowProps {
  title: string;
  meta: ReactNode;
  badge: ReactNode;
  link: { to: string; label: string; description: string };
}

function TaskRow({ title, meta, badge, link }: TaskRowProps) {
  return (
    <li className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_9rem_auto] md:items-center">
      <div className="min-w-0">
        <p className="text-body text-text-primary [overflow-wrap:anywhere]">{title}</p>
        <p className="mt-1 text-small text-text-secondary">{meta}</p>
      </div>
      <div className="flex items-center justify-between gap-4 md:contents">
        <span>{badge}</span>
        <Link to={link.to} aria-label={`${link.label} ${link.description}`} className={LINK_CLASS}>
          {link.label}
        </Link>
      </div>
    </li>
  );
}

function MoreRow({ to, children }: { to: string; children: ReactNode }) {
  return (
    <li className="py-2">
      <Link to={to} className={LINK_CLASS}>
        {children}
      </Link>
    </li>
  );
}

function DraftRows({ drafts }: { drafts: NewsDraftListItem[] }) {
  return (
    <>
      {drafts.slice(0, MAX_ROWS).map((draft) => (
        <TaskRow
          key={draft.id}
          title={draft.title}
          meta={
            <>
              待審新聞草稿 · <span className="font-mono">{draft.week_label}</span> · 建立於{" "}
              <time dateTime={draft.created_at} className="font-mono">
                {DATE_FORMAT.format(new Date(draft.created_at))}
              </time>
            </>
          }
          badge={
            // Absent from a backend older than this page; the two deploy separately.
            draft.qa_status && (
              <>
                <span className="sr-only">QA：</span>
                <StatusBadge status={draft.qa_status} />
              </>
            )
          }
          link={{
            to: `${NEWS_DRAFTS.to}/${draft.id}`,
            label: "審核",
            description: `${draft.title}（${draft.week_label}）`,
          }}
        />
      ))}
      {drafts.length > MAX_ROWS && (
        <MoreRow to={NEWS_DRAFTS.to}>還有 {drafts.length - MAX_ROWS} 份待審草稿</MoreRow>
      )}
    </>
  );
}

function PullRows({ pulls, now }: { pulls: OpenPull[]; now: number }) {
  return (
    <>
      {pulls.slice(0, MAX_ROWS).map((pull) => {
        const { kind, status } = describePull(pull, now);
        return (
          <TaskRow
            key={pull.number}
            title={pull.title}
            meta={
              <>
                待合併的 PR · <span className="font-mono">#{pull.number}</span> · {kind} ·{" "}
                <time dateTime={pull.createdAt}>{formatAge(pull.createdAt, now)}開啟</time>
              </>
            }
            badge={<StatusBadge status={status} />}
            link={{ to: PUBLISHING.to, label: "查看", description: `PR #${pull.number} ${pull.title}` }}
          />
        );
      })}
      {pulls.length > MAX_ROWS && <MoreRow to={PUBLISHING.to}>還有 {pulls.length - MAX_ROWS} 個待合併的 PR</MoreRow>}
    </>
  );
}

const typeLabel = (type: ContentSync["type"]) =>
  CONTENT_NAV.find(({ to }) => to.endsWith(`/${type}`))?.label ?? type;

// What needs a person comes first, so the cut never hides it behind what does not.
const PULL_ORDER: PullStatus[] = ["overdue", "manual_merge", "auto_merge"];

function TasksPanel({
  drafts,
  sync,
  pulls,
}: {
  drafts: Resource<NewsDraftListItem[]>;
  sync: Resource<ContentSync[]>;
  pulls: Resource<OpenPull[]>;
}) {
  const sources = [
    { title: "無法載入新聞草稿", ...drafts },
    { title: "無法檢查尚未送出的變更", ...sync },
    { title: "無法載入待合併的 PR", ...pulls },
  ];
  const loading = sources.some((source) => source.loading);
  const failed = sources.filter(({ error }) => error !== null);

  const needsReview = (draft: NewsDraftListItem) => Number(draft.qa_status === "needs_review");
  const waitingDrafts = (drafts.result?.data ?? [])
    .filter(({ status }) => status === "draft")
    .sort((a, b) => needsReview(b) - needsReview(a));
  // With `pr_open` the differences may already be in the PR, which has its own row.
  const unsent = (sync.result?.data ?? []).filter(({ state }) => state === "pending_changes");
  const now = pulls.result?.loadedAt ?? 0;
  const order = (pull: OpenPull) => PULL_ORDER.indexOf(describePull(pull, now).status);
  const openPulls = [...(pulls.result?.data ?? [])].sort((a, b) => order(a) - order(b));
  const count = waitingDrafts.length + unsent.length + openPulls.length;

  return (
    <Panel
      id="tasks"
      title="待處理"
      loading={loading}
      summary={count > 0 ? `${count} 項` : ""}
      errors={failed}
      onRetry={() => failed.forEach(({ reload }) => reload())}
    >
      {count === 0 && loading && <LoadingRows rows={3} />}
      {/* Only once every source has answered: a failed one may be hiding something. */}
      {count === 0 && !loading && failed.length === 0 && <EmptyState message="目前沒有待處理事項" />}
      {count > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          <DraftRows drafts={waitingDrafts} />
          {unsent.map(({ type, pendingCount }) => (
            <TaskRow
              key={type}
              title={`${typeLabel(type)} 有 ${pendingCount} 項變更尚未送出`}
              meta="送出後會開啟 PR，合併後才會上線"
              badge={<StatusBadge status="pending_changes" />}
              link={{ to: PUBLISHING.to, label: "查看", description: `${typeLabel(type)} 尚未送出的變更` }}
            />
          ))}
          <PullRows pulls={openPulls} now={now} />
        </ul>
      )}
    </Panel>
  );
}

function PublishingPanel({ sync }: { sync: Resource<ContentSync[]> }) {
  return (
    <Panel
      id="publishing"
      title={PUBLISHING.label}
      loading={sync.loading}
      errors={sync.error !== null ? [{ title: "無法檢查與網站的差異", error: sync.error }] : []}
      onRetry={sync.reload}
      link={{ to: PUBLISHING.to, label: "查看發布狀態" }}
    >
      {sync.loading && <LoadingRows />}
      {sync.result?.data.length === 0 && <EmptyState message="沒有可顯示的同步狀態" />}
      {sync.result && sync.result.data.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {sync.result.data.map(({ type, state }) => (
            <li key={type} className="flex items-center justify-between gap-4 py-2">
              <Link to={`/admin/content/${type}`} className={LINK_CLASS}>
                {typeLabel(type)}
              </Link>
              <StatusBadge status={state} />
            </li>
          ))}
        </ul>
      )}
      <a href={DEPLOY_RUNS_URL} target="_blank" rel="noreferrer" className={LINK_CLASS}>
        到 GitHub 查看最近一次部署
      </a>
    </Panel>
  );
}

function ActivityPanel() {
  const activity = useResource((token) => listAuditEntries(token, { page: 1, action: "", type: "" }));
  const entries = activity.result?.data.entries.slice(0, MAX_ROWS);
  return (
    <Panel
      id="activity"
      title="最近活動"
      loading={activity.loading}
      errors={activity.error !== null ? [{ title: "無法載入活動紀錄", error: activity.error }] : []}
      onRetry={activity.reload}
      link={{ to: ACTIVITY.to, label: "查看全部活動" }}
    >
      {activity.loading && <LoadingRows />}
      {entries?.length === 0 && <EmptyState message="還沒有任何活動紀錄" />}
      {entries && entries.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default function OverviewPage() {
  const drafts = useResource(listNewsDrafts);
  const pulls = useResource(listOpenPulls);
  // Used by two panels, requested once.
  const sync = useResource(getContentSync);

  return (
    <>
      <PageHeader title={OVERVIEW.label} description="需要處理的事項、內容是否已上線，以及最近的操作。" />
      <TasksPanel drafts={drafts} sync={sync} pulls={pulls} />
      <PublishingPanel sync={sync} />
      <ActivityPanel />
    </>
  );
}
