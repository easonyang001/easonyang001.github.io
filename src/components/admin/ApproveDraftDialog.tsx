import { DRAFT_LANGUAGES, languageQaStatus, type NewsDraftRecord } from "../../lib/admin/newsDrafts.ts";
import type { WeeklyBriefDocument } from "../../lib/news/weeklyBrief.ts";
import ConfirmDialog from "./ui/ConfirmDialog.tsx";
import StatusBadge from "./ui/StatusBadge.tsx";

interface ApproveDraftDialogProps {
  /** As stored: approving publishes what the database has. */
  draft: NewsDraftRecord;
  /** The draft's content, or null when it is a single Markdown article. */
  brief: WeeklyBriefDocument | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before approving, and lists what will go live. */
export default function ApproveDraftDialog({ draft, brief, onConfirm, onCancel }: ApproveDraftDialogProps) {
  // Keep in step with briefToEntries in server/src/newsEntries.ts.
  const entries = brief
    ? [brief.translations["zh-TW"].title, `論文精讀｜${brief.translations["zh-TW"].title}`]
    : [draft.title];

  return (
    <ConfirmDialog
      title="核准並發布？"
      description={
        <>
          <p>核准後會開啟 Pull Request，檢查通過就會自動合併並上線。</p>
          <dl className="mt-4 space-y-4 text-small [&_dd]:mt-1 [&_dd]:text-text-primary">
            <div>
              <dt>週次</dt>
              <dd className="font-mono">{draft.week_label}</dd>
            </div>
            <div>
              <dt>將發布的條目（{entries.length}）</dt>
              <dd>
                <ul className="list-disc space-y-1 pl-5">
                  {entries.map((title) => (
                    <li key={title}>{title}</li>
                  ))}
                </ul>
              </dd>
            </div>
            <div>
              <dt>語言</dt>
              <dd>
                {brief ? `${DRAFT_LANGUAGES.map(({ label }) => label).join("、")}（論文精讀只有中文）` : "單一版本，不分語言"}
              </dd>
            </div>
            <div>
              <dt>QA 檢查</dt>
              <dd className="space-y-2">
                {DRAFT_LANGUAGES.map(({ key, label }) => (
                  <span key={key} className="flex items-center justify-between gap-3">
                    {label} <StatusBadge status={languageQaStatus(draft.qa_report?.[key])} />
                  </span>
                ))}
              </dd>
            </div>
          </dl>
        </>
      }
      confirmLabel="核准並發布"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
