import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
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
  checkPublishStatus,
  listNewsDrafts,
  type NewsDraftListItem,
  type NewsDraftStatus,
  type PublishStatus,
  type QaStatus,
} from "../../lib/admin/newsDrafts.ts";
import { useOnReturn } from "../../lib/admin/useOnReturn.ts";
import { useAdminSession } from "./adminSession.ts";

// sv-SE formats as YYYY-MM-DD.
const DATE_FORMAT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" });

/** "2026-W33", plus which draft of that week it is when a manual run added more. */
function weekText(item: NewsDraftListItem, items: NewsDraftListItem[]): string {
  const earlier = items.filter((other) => other.week_label === item.week_label && other.created_at < item.created_at);
  return earlier.length > 0 ? `${item.week_label} · 同週第 ${earlier.length + 1} 份` : item.week_label;
}

const OUTCOME_TEXT: Partial<Record<NewsDraftStatus, string>> = {
  published: "份已發布",
  draft: "份的 PR 已關閉，回到待審",
  approved: "份尚未合併",
};

/** E.g. "1 份已發布、2 份尚未合併". */
function outcomeText(results: PublishStatus[]): string {
  return Object.entries(OUTCOME_TEXT)
    .map(([status, text]) => ({ text, count: results.filter((result) => result.status === status).length }))
    .filter(({ count }) => count > 0)
    .map(({ text, count }) => `${count} ${text}`)
    .join("、");
}

export default function NewsDraftsListPage() {
  const { token } = useAdminSession();
  const [items, setItems] = useState<NewsDraftListItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [status, setStatus] = useState<NewsDraftStatus | "">("draft");
  const [qa, setQa] = useState<QaStatus | "">("");

  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState("");
  const [checkError, setCheckError] = useState<string | null>(null);

  const checkButton = useRef<HTMLButtonElement>(null);
  const statusSelect = useRef<HTMLSelectElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(await listNewsDrafts(token));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // Not keyed on token: a re-login must not load the page again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const all = items ?? [];
  const publishing = all.filter((item) => item.status === "approved");

  const checkPublishing = async () => {
    if (checking || publishing.length === 0) return;
    const fromButton = document.activeElement === checkButton.current;
    setChecking(true);
    setCheckError(null);
    const results = new Map<string, PublishStatus>();
    let failure: string | null = null;
    await Promise.all(
      publishing.map(async ({ id }) => {
        try {
          results.set(id, await checkPublishStatus(token, id));
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error);
        }
      }),
    );
    flushSync(() => {
      setItems((current) => current && current.map((item) => ({ ...item, ...results.get(item.id) })));
      setCheckResult(outcomeText([...results.values()]));
      setCheckError(failure);
      setChecking(false);
    });
    // The button was disabled meanwhile, and is gone once nothing is being published.
    if (fromButton) (checkButton.current ?? summary.current)?.focus();
  };
  useOnReturn(() => void checkPublishing());

  const visible = all.filter((item) => (!status || item.status === status) && (!qa || item.qa_status === qa));

  const showAll = () => {
    setStatus("");
    setQa("");
    statusSelect.current?.focus();
  };

  let summaryText = "";
  if (loading) summaryText = "載入中…";
  else if (all.length > 0) {
    summaryText = status || qa ? `顯示 ${visible.length}／${all.length} 份` : `共 ${all.length} 份`;
  }

  return (
    <>
      <PageHeader title="新聞草稿" description="每週自動產生的草稿，核准後會開啟 Pull Request。" />

      <div className="mt-8 space-y-4">
        {all.length > 0 && (
          <div role="search" aria-label="新聞草稿列表" className="grid grid-cols-2 gap-4 md:grid-cols-[12rem_12rem]">
            <Field label="狀態">
              <Select
                ref={statusSelect}
                value={status}
                onChange={(event) => setStatus(event.target.value as NewsDraftStatus | "")}
              >
                <option value="">全部狀態</option>
                <option value="draft">待審</option>
                <option value="approved">發布中</option>
                <option value="published">已發布</option>
                <option value="rejected">已退回</option>
              </Select>
            </Field>
            <Field label="QA 結果">
              <Select value={qa} onChange={(event) => setQa(event.target.value as QaStatus | "")}>
                <option value="">全部結果</option>
                <option value="needs_review">需檢查</option>
                <option value="pass">檢查通過</option>
                <option value="none">無報告</option>
              </Select>
            </Field>
          </div>
        )}

        {loadError !== null && (
          <>
            <InlineAlert title="無法載入列表">
              <p>{loadError}</p>
            </InlineAlert>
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

        {checkError !== null && <InlineAlert title="無法檢查發布狀態">{checkError}</InlineAlert>}
        {(publishing.length > 0 || checkResult) && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-md border border-border bg-surface px-4 py-3 text-small text-text-secondary">
            <p role="status">{checkResult ? `檢查結果：${checkResult}` : `${publishing.length} 份草稿發布中，等待 PR 合併`}</p>
            {publishing.length > 0 && (
              <Button
                ref={checkButton}
                variant="secondary"
                busy={checking}
                busyLabel="檢查中…"
                onClick={() => void checkPublishing()}
              >
                重新檢查
              </Button>
            )}
          </div>
        )}

        <p ref={summary} role="status" tabIndex={-1} className="min-h-5 text-small text-text-secondary outline-none">
          {summaryText}
        </p>

        {!items && loading && <LoadingRows />}
        {items && visible.length === 0 && (
          <EmptyState
            message={
              all.length === 0 || (status === "draft" && !qa)
                ? "目前沒有待審草稿。下一份會在週一自動產生。"
                : "沒有符合條件的草稿"
            }
            action={
              all.length > 0 && (
                <Button variant="secondary" onClick={showAll}>
                  顯示全部草稿
                </Button>
              )
            }
          />
        )}

        {visible.length > 0 && (
          <ul className="divide-y divide-border border-y border-border">
            {visible.map((item) => (
              <li
                key={item.id}
                className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 md:grid-cols-[minmax(0,1fr)_7rem_7rem_9rem_auto] md:py-4"
              >
                <p className="break-words text-body text-text-primary">{item.title}</p>

                {/* Under the title on phones; from 768px its parts become cells of the row. */}
                <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 md:contents">
                  <p className="flex w-full flex-wrap items-center gap-x-3 font-mono text-small text-text-secondary md:col-start-1 md:row-start-2 md:w-auto">
                    <span>{weekText(item, all)}</span>
                    {item.pr_url && (
                      <a
                        href={item.pr_url}
                        target="_blank"
                        rel="noreferrer"
                        // Above the link that covers the row on phones.
                        className={`relative z-10 inline-flex min-h-11 items-center rounded-md text-accent-hover hover:text-text-primary md:min-h-0 ${FOCUS_RING}`}
                      >
                        {item.pr_number ? `PR #${item.pr_number}` : "Pull Request"}
                      </a>
                    )}
                    {item.pr_url && item.status === "draft" && <span>已關閉，未合併</span>}
                  </p>
                  <span className="shrink-0 md:col-start-2 md:row-span-2 md:row-start-1">
                    <StatusBadge status={item.status} label={item.status === "draft" ? "待審" : undefined} />
                  </span>
                  <span className="shrink-0 md:col-start-3 md:row-span-2 md:row-start-1">
                    {/* Absent from a backend older than this page; the two deploy separately. */}
                    {item.qa_status && (
                      <>
                        <span className="sr-only">QA：</span>
                        <StatusBadge status={item.qa_status} />
                      </>
                    )}
                  </span>
                  <div className="ml-auto shrink-0 font-mono text-small text-text-secondary md:col-start-4 md:row-span-2 md:row-start-1 md:ml-0">
                    <p>
                      <span className="sr-only md:not-sr-only">建立 </span>
                      <time dateTime={item.created_at}>{DATE_FORMAT.format(new Date(item.created_at))}</time>
                    </p>
                    {item.reviewed_at && (
                      <p className="sr-only md:not-sr-only">
                        審核 <time dateTime={item.reviewed_at}>{DATE_FORMAT.format(new Date(item.reviewed_at))}</time>
                      </p>
                    )}
                  </div>
                </div>

                <Link
                  to={item.id}
                  aria-label={`${item.status === "draft" ? "審核" : "檢視"} ${item.title}（${weekText(item, all)}）`}
                  // Below 768px the link covers the whole row, except the pull request link above it.
                  className={`col-start-2 row-start-1 inline-flex min-h-11 items-center rounded-md px-2 text-small font-medium text-accent-hover transition-colors duration-150 after:absolute after:inset-0 hover:text-text-primary md:col-start-5 md:row-span-2 md:min-h-9 md:after:hidden ${FOCUS_RING}`}
                >
                  {item.status === "draft" ? "審核" : "檢視"}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
