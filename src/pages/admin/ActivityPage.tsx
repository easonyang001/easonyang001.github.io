import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Button from "../../components/admin/ui/Button.tsx";
import Field from "../../components/admin/ui/Field.tsx";
import { FOCUS_RING } from "../../components/admin/ui/fieldContext.ts";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import { EmptyState, LoadingRows } from "../../components/admin/ui/ListStates.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import Select from "../../components/admin/ui/Select.tsx";
import StatusBadge from "../../components/admin/ui/StatusBadge.tsx";
import {
  ACTION_LABELS,
  actionLabel,
  auditEntity,
  auditNotes,
  ENTITY_LABELS,
  listAuditEntries,
  type AuditEntry,
  type AuditPage,
  type AuditQuery,
} from "../../lib/admin/audit.ts";
import { pullUrl } from "../../lib/admin/publishing.ts";
import { ACTIVITY } from "../../lib/admin/routes.ts";
import { useAdminSession } from "./adminSession.ts";

// sv-SE formats as YYYY-MM-DD HH:mm.
const TIME_FORMAT = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Taipei",
  dateStyle: "short",
  timeStyle: "short",
});

const FIRST_PAGE: AuditQuery = { page: 1, action: "", type: "" };
const LINK_CLASS = `inline-flex min-h-11 min-w-0 items-center rounded-md text-accent-hover transition-colors duration-150 hover:text-text-primary md:min-h-0 ${FOCUS_RING}`;

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));

export function EntryRow({ entry }: { entry: AuditEntry }) {
  const entity = auditEntity(entry);
  const notes = auditNotes(entry);
  const { prNumber } = entry.metadata;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 md:grid-cols-[10rem_8rem_minmax(0,1fr)_auto] md:py-4">
      <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3 text-body md:col-start-3 md:row-start-1 md:min-h-0">
        <span className="text-text-primary">{actionLabel(entry)}</span>
        {entity?.to ? (
          <Link to={entity.to} className={LINK_CLASS}>
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{entity.label}</span>
          </Link>
        ) : (
          entity && <span className="min-w-0 text-text-secondary [overflow-wrap:anywhere]">{entity.label}</span>
        )}
      </div>
      <span className="col-start-2 row-start-1 md:col-start-4">
        <StatusBadge status={entry.result} />
      </span>

      {(notes.length > 0 || prNumber) && (
        <div className="col-span-2 flex flex-wrap items-center gap-x-3 text-small text-text-secondary md:col-span-1 md:col-start-3 md:row-start-2">
          {notes.map((note) => (
            <span key={note}>{note}</span>
          ))}
          {prNumber && (
            <a
              href={pullUrl(prNumber)}
              target="_blank"
              rel="noreferrer"
              aria-label={`在 GitHub 檢視 PR #${prNumber}`}
              className={LINK_CLASS}
            >
              PR #{prNumber}
            </a>
          )}
        </div>
      )}

      {/* Under the action on phones; the first two columns from 768px. */}
      <div className="col-span-2 flex flex-wrap gap-x-3 text-small text-text-secondary md:contents">
        <time dateTime={entry.at} className="font-mono md:col-start-1 md:row-start-1">
          {TIME_FORMAT.format(new Date(entry.at))}
        </time>
        <span className="min-w-0 [overflow-wrap:anywhere] md:col-start-2 md:row-start-1">
          <span className="sr-only">操作者：</span>
          {entry.actor ?? "未登入"}
        </span>
      </div>
    </li>
  );
}

export default function ActivityPage() {
  const { token } = useAdminSession();
  /** What was asked for last; `data` may still be the answer to the one before. */
  const [query, setQuery] = useState(FIRST_PAGE);
  const [data, setData] = useState<AuditPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const actionSelect = useRef<HTMLSelectElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);
  const latestRequest = useRef(0);

  const load = async (next: AuditQuery) => {
    const request = ++latestRequest.current;
    setQuery(next);
    setLoading(true);
    setLoadError(null);
    try {
      const result = await listAuditEntries(token, next);
      if (request === latestRequest.current) setData(result);
    } catch (error) {
      if (request !== latestRequest.current) return;
      // Rows of another page or filter would contradict the controls.
      setData(null);
      setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load(FIRST_PAGE);
    // Not keyed on token: a re-login must not load the page again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goTo = (page: number) => {
    // Back to the top of the list; the button may also become disabled.
    summary.current?.focus();
    void load({ ...query, page });
  };

  const entries = data?.entries ?? [];
  const filtering = Boolean(query.action || query.type);

  let summaryText = "";
  if (loading) summaryText = "載入中…";
  else if (entries.length > 0) summaryText = `第 ${query.page} 頁，${entries.length} 筆`;

  let empty = { message: "還沒有任何活動紀錄", label: "", next: FIRST_PAGE };
  if (query.page > 1) empty = { message: "這一頁沒有紀錄", label: "回到第 1 頁", next: { ...query, page: 1 } };
  else if (filtering) empty = { message: "沒有符合條件的紀錄", label: "清除篩選", next: FIRST_PAGE };

  return (
    <>
      <PageHeader title={ACTIVITY.label} description="登入與內容操作的紀錄，新的在前。時間為台灣時間。" />

      <div className="mt-8 space-y-4">
        <div role="search" aria-label="活動紀錄" className="grid grid-cols-2 gap-4 md:grid-cols-[12rem_12rem]">
          <Field label="動作">
            <Select
              ref={actionSelect}
              value={query.action}
              onChange={(event) =>
                void load({ ...query, page: 1, action: event.target.value as AuditQuery["action"] })
              }
            >
              <option value="">全部動作</option>
              {options(ACTION_LABELS)}
            </Select>
          </Field>
          <Field label="類型">
            <Select
              value={query.type}
              onChange={(event) => void load({ ...query, page: 1, type: event.target.value as AuditQuery["type"] })}
            >
              <option value="">全部類型</option>
              {options(ENTITY_LABELS)}
            </Select>
          </Field>
        </div>

        {loadError !== null && (
          <>
            <InlineAlert title="無法載入列表">
              <p>{loadError}</p>
            </InlineAlert>
            <Button variant="secondary" onClick={() => goTo(query.page)}>
              重試
            </Button>
          </>
        )}

        <p ref={summary} role="status" tabIndex={-1} className="min-h-5 text-small text-text-secondary outline-none">
          {summaryText}
        </p>

        {!data && loading && <LoadingRows />}
        {data && !loading && entries.length === 0 && (
          <EmptyState
            message={empty.message}
            action={
              empty.label && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    // This button goes away while loading.
                    actionSelect.current?.focus();
                    void load(empty.next);
                  }}
                >
                  {empty.label}
                </Button>
              )
            }
          />
        )}

        {entries.length > 0 && (
          <ul aria-busy={loading} className="divide-y divide-border border-y border-border">
            {entries.map((entry) => (
              <EntryRow key={entry.id} entry={entry} />
            ))}
          </ul>
        )}

        {data && entries.length > 0 && (data.page > 1 || data.hasMore) && (
          <nav aria-label="活動紀錄分頁" className="flex items-center justify-between gap-4">
            <Button variant="secondary" disabled={loading || data.page === 1} onClick={() => goTo(data.page - 1)}>
              上一頁
            </Button>
            <Button variant="secondary" disabled={loading || !data.hasMore} onClick={() => goTo(data.page + 1)}>
              下一頁
            </Button>
          </nav>
        )}
      </div>
    </>
  );
}
