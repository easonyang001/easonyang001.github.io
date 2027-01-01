import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Button from "../../components/admin/ui/Button.tsx";
import ConfirmDialog from "../../components/admin/ui/ConfirmDialog.tsx";
import Field from "../../components/admin/ui/Field.tsx";
import { FOCUS_RING } from "../../components/admin/ui/fieldContext.ts";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import { EmptyState, LoadingRows } from "../../components/admin/ui/ListStates.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import RowMenu, { type RowMenuItem } from "../../components/admin/ui/RowMenu.tsx";
import Select from "../../components/admin/ui/Select.tsx";
import StatusBadge from "../../components/admin/ui/StatusBadge.tsx";
import TextInput from "../../components/admin/ui/TextInput.tsx";
import { AdminApiError } from "../../lib/admin/apiClient.ts";
import {
  archiveDraft,
  deleteDraft,
  listDrafts,
  publishDraft,
  type DraftStatus,
  type DraftSummary,
} from "../../lib/admin/content.ts";
import { CONTENT_TYPES, type ContentTypeConfig } from "../../lib/admin/contentFields.ts";
import { useAdminSession } from "./adminSession.ts";
import AdminNotFoundPage from "./AdminNotFoundPage.tsx";
import ContentSyncStatus from "./ContentSyncStatus.tsx";

// sv-SE formats as YYYY-MM-DD.
const DATE_FORMAT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" });

interface Notice {
  text: string;
  prUrl?: string;
}

export default function ContentListPage() {
  const { type } = useParams();
  const config = CONTENT_TYPES.find((c) => c.key === type);
  return config ? <ContentList config={config} /> : <AdminNotFoundPage />;
}

function ErrorAlert({ title, error }: { title: string; error: unknown }) {
  const details = error instanceof AdminApiError ? error.details : [];
  return (
    <InlineAlert title={title}>
      <p>{error instanceof AdminApiError ? error.summary : String(error)}</p>
      {details.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-4">
          {details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
    </InlineAlert>
  );
}

function AddLink() {
  return (
    <Link
      to="new"
      className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-md bg-accent-strong px-4 py-2 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85 md:min-h-0 ${FOCUS_RING}`}
    >
      新增
    </Link>
  );
}

function ContentList({ config }: { config: ContentTypeConfig }) {
  const { token } = useAdminSession();
  const [items, setItems] = useState<DraftSummary[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<DraftStatus | "">("");

  /** What the running action is doing, e.g. 發布中…. One at a time. */
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ title: string; error: unknown } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DraftSummary | null>(null);

  /** Publishing, archiving and deleting change what there is to submit. */
  const [syncReload, setSyncReload] = useState(0);

  const searchInput = useRef<HTMLInputElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);

  const slugOf = (item: DraftSummary) => String(item[config.idKey]);
  const titleOf = (item: DraftSummary) => String(item[config.titleKey] || slugOf(item));

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(await listDrafts(token, config.key));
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

  // An action can remove the row that had focus, by deleting it or moving it out of the filter.
  useEffect(() => {
    if (notice && !busyLabel && document.activeElement === document.body) summary.current?.focus();
  }, [notice, busyLabel]);

  const runAction = async (verb: string, action: () => Promise<Notice>) => {
    setBusyLabel(`${verb}中…`);
    setActionError(null);
    setNotice(null);
    try {
      setNotice(await action());
      setSyncReload((n) => n + 1);
      await load();
    } catch (error) {
      setActionError({ title: `${verb}失敗`, error });
    } finally {
      setBusyLabel(null);
    }
  };

  const publish = (item: DraftSummary) =>
    runAction("發布", async () => {
      const { prUrl } = await publishDraft(token, config.key, item.id);
      return { text: `已為「${titleOf(item)}」開啟 Pull Request，合併後才會上線。`, prUrl };
    });

  const archive = (item: DraftSummary) =>
    runAction("封存", async () => {
      await archiveDraft(token, config.key, item.id);
      return { text: `已封存「${titleOf(item)}」。` };
    });

  const remove = (item: DraftSummary) =>
    runAction("刪除", async () => {
      await deleteDraft(token, config.key, item.id);
      return { text: `已刪除「${titleOf(item)}」。` };
    });

  const menuItems = (item: DraftSummary): RowMenuItem[] => [
    ...(item.status !== "published" ? [{ label: "發布（開 PR）", onSelect: () => void publish(item) }] : []),
    ...(item.status !== "archived" ? [{ label: "封存", onSelect: () => void archive(item) }] : []),
    ...(item.status === "draft"
      ? [{ label: "刪除", destructive: true, onSelect: () => setPendingDelete(item) }]
      : []),
  ];

  const needle = query.trim().toLowerCase();
  const visible = (items ?? []).filter(
    (item) =>
      (!status || item.status === status) &&
      (titleOf(item).toLowerCase().includes(needle) || slugOf(item).toLowerCase().includes(needle)),
  );
  const filtering = Boolean(needle || status);

  const clearFilters = () => {
    setQuery("");
    setStatus("");
    searchInput.current?.focus();
  };

  let summaryText = "";
  if (busyLabel) summaryText = busyLabel;
  else if (loading) summaryText = "載入中…";
  else if (items?.length) summaryText = filtering ? `顯示 ${visible.length}／${items.length} 項` : `共 ${items.length} 項`;

  return (
    <>
      <div className="flex items-start justify-between gap-6">
        <PageHeader title={config.label} description="發布會開啟 Pull Request，不會直接寫入 main。" />
        <AddLink />
      </div>

      <div className="mt-6">
        <ContentSyncStatus configs={[config]} reloadKey={syncReload} disabled={busyLabel !== null} />
      </div>

      <div className="mt-8 space-y-4">
        {items && items.length > 0 && (
          <div role="search" aria-label={`${config.label} 列表`} className="grid gap-4 md:grid-cols-[minmax(0,1fr)_12rem]">
            <Field label="搜尋">
              <TextInput
                ref={searchInput}
                type="search"
                placeholder={config.titleKey === "name" ? "姓名或 slug" : "標題或 slug"}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </Field>
            <Field label="狀態">
              <Select value={status} onChange={(event) => setStatus(event.target.value as DraftStatus | "")}>
                <option value="">全部狀態</option>
                <option value="draft">草稿</option>
                <option value="published">已發布</option>
                <option value="archived">已封存</option>
              </Select>
            </Field>
          </div>
        )}

        {actionError && <ErrorAlert {...actionError} />}
        {notice && (
          <InlineAlert tone="info" title={notice.text}>
            {notice.prUrl && (
              <a
                href={notice.prUrl}
                target="_blank"
                rel="noreferrer"
                className={`inline-flex min-h-11 items-center rounded-md font-medium text-accent-hover hover:text-text-primary md:min-h-0 ${FOCUS_RING}`}
              >
                在 GitHub 檢視 Pull Request
              </a>
            )}
          </InlineAlert>
        )}
        {loadError !== null && (
          <>
            <ErrorAlert title={items ? "無法更新列表，以下可能不是最新內容" : "無法載入列表"} error={loadError} />
            <Button
              variant="secondary"
              onClick={() => {
                // This button goes away while loading.
                summary.current?.focus();
                void load();
              }}
            >
              重試
            </Button>
          </>
        )}

        <p ref={summary} role="status" tabIndex={-1} className="min-h-5 text-small text-text-secondary outline-none">
          {summaryText}
        </p>

        {!items && loading && <LoadingRows />}
        {items?.length === 0 && <EmptyState message="還沒有任何項目" action={<AddLink />} />}
        {items && items.length > 0 && visible.length === 0 && (
          <EmptyState
            message="沒有符合條件的項目"
            action={
              <Button variant="secondary" onClick={clearFilters}>
                清除搜尋與篩選
              </Button>
            }
          />
        )}

        {visible.length > 0 && (
          <ul className="divide-y divide-border border-y border-border">
            {visible.map((item) => (
              <li
                key={item.id}
                className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 md:grid-cols-[minmax(0,1fr)_6rem_9rem_auto] md:py-4"
              >
                <p className="break-words text-body text-text-primary">{titleOf(item)}</p>

                {/* One line under the title on phones; from 768px its parts become cells of the row. */}
                <div className="col-span-2 row-start-2 flex min-w-0 items-center gap-3 md:contents">
                  <p
                    title={slugOf(item)}
                    className="min-w-0 truncate font-mono text-small text-text-secondary md:col-start-1 md:row-start-2"
                  >
                    {slugOf(item)}
                  </p>
                  <span className="ml-auto shrink-0 md:col-start-2 md:row-span-2 md:row-start-1 md:ml-0">
                    <StatusBadge status={item.status} />
                  </span>
                  <p className="shrink-0 font-mono text-small text-text-secondary md:col-start-3 md:row-span-2 md:row-start-1">
                    <span className="sr-only md:not-sr-only">更新 </span>
                    <time dateTime={item.updated_at}>{DATE_FORMAT.format(new Date(item.updated_at))}</time>
                  </p>
                </div>

                <div className="col-start-2 row-start-1 flex items-center gap-1 md:col-start-4 md:row-span-2">
                  <Link
                    to={item.id}
                    aria-label={`編輯 ${titleOf(item)}`}
                    // Below 768px the link covers the whole row, except the menu button above it.
                    className={`inline-flex min-h-11 items-center rounded-md px-2 text-small font-medium text-accent-hover transition-colors duration-150 after:absolute after:inset-0 hover:text-text-primary md:min-h-9 md:after:hidden ${FOCUS_RING}`}
                  >
                    編輯
                  </Link>
                  <RowMenu label={`更多操作：${titleOf(item)}`} items={menuItems(item)} busy={busyLabel !== null} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title="刪除這份草稿？"
          description={`「${titleOf(pendingDelete)}」刪除後無法復原。`}
          confirmLabel="刪除"
          destructive
          onConfirm={() => {
            setPendingDelete(null);
            void remove(pendingDelete);
          }}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </>
  );
}
