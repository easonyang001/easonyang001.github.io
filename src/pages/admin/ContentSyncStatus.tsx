import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import Button from "../../components/admin/ui/Button.tsx";
import ConfirmDialog from "../../components/admin/ui/ConfirmDialog.tsx";
import { FOCUS_RING } from "../../components/admin/ui/fieldContext.ts";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import StatusBadge from "../../components/admin/ui/StatusBadge.tsx";
import { AdminApiError } from "../../lib/admin/apiClient.ts";
import type { ContentTypeConfig } from "../../lib/admin/contentFields.ts";
import { getContentSync, submitChanges, type ContentSync, type SubmitResult } from "../../lib/admin/publishing.ts";
import { useAdminSession } from "./adminSession.ts";

const errorText = (error: unknown) => (error instanceof AdminApiError ? error.summary : String(error));

function PullLink({ href, number }: { href: string; number: number }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`在 GitHub 檢視 PR #${number}`}
      className={`inline-flex min-h-11 items-center rounded-md font-medium text-accent-hover transition-colors duration-150 hover:text-text-primary md:min-h-0 ${FOCUS_RING}`}
    >
      PR #{number}
    </a>
  );
}

function describeSync({ state, pendingCount, pulls }: ContentSync): string {
  if (pendingCount === 0) return pulls.length > 0 ? "網站與後台內容一致，仍有 PR 未合併。" : "網站與後台內容一致。";
  if (state === "pr_open") return `與網站有 ${pendingCount} 項差異，可能已包含在待合併的 PR。`;
  return `有 ${pendingCount} 項變更尚未送出。`;
}

interface SyncRowProps {
  config: ContentTypeConfig;
  sync: ContentSync;
  showName: boolean;
  disabled: boolean;
  reloadKey: number;
  onSubmitted: () => void;
}

function SyncRow({ config, sync, showName, disabled, reloadKey, onSubmitted }: SyncRowProps) {
  const { token } = useAdminSession();
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  /** Slugs the backend refused to remove without a confirmation. */
  const [removals, setRemovals] = useState<string[] | null>(null);
  const status = useRef<HTMLDivElement>(null);

  // The last outcome says nothing about changes made since.
  useEffect(() => {
    setResult(null);
    setError(null);
  }, [reloadKey]);

  const submit = async (confirmRemovals: boolean) => {
    // The button is disabled while submitting, which would drop focus.
    status.current?.focus();
    setSubmitting(true);
    setResult(null);
    setError(null);
    try {
      setResult(await submitChanges(token, config.key, confirmRemovals));
      onSubmitted();
    } catch (err) {
      if (!confirmRemovals && err instanceof AdminApiError && err.isConflict && err.details.length > 0) {
        setRemovals(err.details);
      } else {
        setError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const changes = [
    { label: "新增", slugs: sync.added },
    { label: "修改", slugs: sync.changed },
    { label: "移除", slugs: sync.removed },
  ].filter(({ slugs }) => slugs.length > 0);

  return (
    <div className="grid gap-x-6 gap-y-3 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
      <div className="min-w-0 text-small text-text-secondary">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {showName && <h3 className="text-body text-text-primary">{config.label}</h3>}
          <StatusBadge status={sync.state} />
          {sync.pulls.map((pull) => (
            <PullLink key={pull.number} href={pull.url} number={pull.number} />
          ))}
        </div>
        <div ref={status} role="status" tabIndex={-1} className="mt-2 outline-none">
          {submitting && "送出中…"}
          {!submitting && !result && describeSync(sync)}
          {!submitting && result?.result === "in_sync" && "網站已是最新內容，沒有需要送出的變更。"}
          {!submitting && result && result.result !== "in_sync" && (
            <>
              {result.result === "opened" ? "已開啟 " : "已更新 "}
              <PullLink href={result.prUrl} number={result.prNumber} />
              ，合併後才會上線。
            </>
          )}
        </div>
        {changes.length > 0 && (
          <details className="group mt-1">
            <summary
              className={`flex min-h-11 w-fit cursor-pointer items-center gap-1 rounded-md transition-colors duration-150 hover:text-text-primary md:min-h-0 ${FOCUS_RING}`}
            >
              <ChevronRight size={14} aria-hidden="true" className="group-open:rotate-90" />
              {changes.map(({ label, slugs }) => `${label} ${slugs.length}`).join("、")}
            </summary>
            <dl className="mt-2 space-y-2">
              {changes.map(({ label, slugs }) => (
                <div key={label}>
                  <dt className="text-text-primary">{label}</dt>
                  <dd className="break-words font-mono">{slugs.join(", ")}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>

      {sync.pendingCount > 0 && (
        <Button
          variant="secondary"
          className="justify-self-start"
          aria-label={submitting ? undefined : `送出變更（${sync.pendingCount} 項）：${config.label}`}
          busy={submitting}
          busyLabel="送出中…"
          disabled={disabled}
          onClick={() => void submit(false)}
        >
          送出變更（{sync.pendingCount} 項）
        </Button>
      )}

      {error !== null && (
        <div className="md:col-span-2">
          <InlineAlert title="送出失敗">{errorText(error)}</InlineAlert>
        </div>
      )}

      {removals && (
        <ConfirmDialog
          title={`從網站移除 ${removals.length} 筆 ${config.label}？`}
          description={
            <>
              <p>送出的 PR 合併後，這些現有內容會從網站消失：</p>
              <ul className="mt-3 list-disc space-y-1 pl-4 font-mono text-small text-text-primary">
                {removals.map((slug) => (
                  <li key={slug}>{slug}</li>
                ))}
              </ul>
            </>
          }
          confirmLabel="移除並送出"
          destructive
          onConfirm={() => {
            setRemovals(null);
            void submit(true);
          }}
          onCancel={() => setRemovals(null)}
        />
      )}
    </div>
  );
}

interface ContentSyncStatusProps {
  configs: ContentTypeConfig[];
  /** Checks again whenever this changes. */
  reloadKey: number;
  /** Names each type, for a page that shows more than one. */
  showNames?: boolean;
  /** Set while another action on the page is running. */
  disabled?: boolean;
  onSubmitted?: () => void;
}

/** How each content type differs from the live site, with a button that sends the differences as one PR. */
export default function ContentSyncStatus({
  configs,
  reloadKey,
  showNames = false,
  disabled = false,
  onSubmitted,
}: ContentSyncStatusProps) {
  const { token } = useAdminSession();
  const [syncs, setSyncs] = useState<ContentSync[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [retries, setRetries] = useState(0);

  useEffect(() => {
    // An older check must not overwrite a newer one.
    let current = true;
    setLoadError(null);
    getContentSync(token).then(
      (loaded) => current && setSyncs(loaded),
      (error: unknown) => current && setLoadError(error),
    );
    return () => {
      current = false;
    };
    // Not keyed on token: a re-login must not check again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey, retries]);

  const reload = () => setRetries((n) => n + 1);

  return (
    <div className="space-y-4">
      {loadError !== null && (
        <InlineAlert
          tone="warning"
          title={syncs ? "無法更新同步狀態，以下可能不是最新狀態" : "無法檢查與網站的差異"}
        >
          <p>{errorText(loadError)}</p>
          <Button variant="text" className="-ml-2" onClick={reload}>
            重新檢查
          </Button>
        </InlineAlert>
      )}
      {!syncs && loadError === null && (
        <p className="border-y border-border py-4 text-small text-text-secondary">正在比對網站內容…</p>
      )}
      {syncs && (
        <div className="divide-y divide-border border-y border-border">
          {configs.map((config) => {
            const sync = syncs.find(({ type }) => type === config.key);
            return (
              sync && (
                <SyncRow
                  key={config.key}
                  config={config}
                  sync={sync}
                  showName={showNames}
                  disabled={disabled}
                  reloadKey={reloadKey}
                  onSubmitted={() => {
                    reload();
                    onSubmitted?.();
                  }}
                />
              )
            );
          })}
        </div>
      )}
    </div>
  );
}
