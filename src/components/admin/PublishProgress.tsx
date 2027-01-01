import { forwardRef } from "react";
import type { NewsDraftPull, NewsDraftStatus } from "../../lib/admin/newsDrafts.ts";
import Button from "./ui/Button.tsx";
import { FOCUS_RING } from "./ui/fieldContext.ts";
import InlineAlert from "./ui/InlineAlert.tsx";
import StatusBadge from "./ui/StatusBadge.tsx";

const TIME_FORMAT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });

export function PullLink({ url, number }: { url: string; number?: number | null }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex min-h-11 items-center rounded-md font-medium text-accent-hover underline underline-offset-4 md:min-h-0 ${FOCUS_RING}`}
    >
      {number ? `PR #${number}` : "Pull Request"}
    </a>
  );
}

interface PublishProgressProps {
  draft: { status: NewsDraftStatus } & Partial<NewsDraftPull>;
  checking: boolean;
  /** Epoch milliseconds of the last check on this page. */
  checkedAt: number | null;
  onCheck: () => void;
}

/** What became of the pull request that approving the draft opened. The ref is the check button's. */
const PublishProgress = forwardRef<HTMLButtonElement, PublishProgressProps>(function PublishProgress(
  { draft: { status, pr_url: url, pr_number: number }, checking, checkedAt, onCheck },
  ref,
) {
  const pull = url && <PullLink url={url} number={number} />;

  if (status === "approved") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-md border border-border-strong bg-surface px-4 py-3 text-small text-text-secondary">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <StatusBadge status="approved" />
          <p>{pull ? <>{pull} 合併後才會出現在網站上。</> : "合併後才會出現在網站上。"}</p>
          <p role="status">{checkedAt !== null && !checking && `${TIME_FORMAT.format(checkedAt)} 檢查：尚未合併`}</p>
        </div>
        <Button ref={ref} variant="secondary" busy={checking} busyLabel="檢查中…" onClick={onCheck}>
          重新檢查
        </Button>
      </div>
    );
  }
  if (status === "draft" && pull) {
    return (
      <InlineAlert tone="warning" title="上次核准沒有上線">
        {pull} 已關閉，沒有合併。這份草稿回到待審，可以修改後再核准。
      </InlineAlert>
    );
  }
  if (status === "published" && checkedAt !== null) {
    return (
      <InlineAlert tone="info" title="已發布">
        內容已合併，網站會在部署完成後更新。
      </InlineAlert>
    );
  }
  return null;
});

export default PublishProgress;
