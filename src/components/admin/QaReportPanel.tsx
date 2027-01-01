import type { NewsDraftRecord, QaReport } from "../../lib/admin/newsDrafts.ts";
import { FOCUS_RING } from "./ui/fieldContext.ts";
import InlineAlert from "./ui/InlineAlert.tsx";
import StatusBadge from "./ui/StatusBadge.tsx";

const LANGUAGES = [
  { key: "zh-TW", label: "中文" },
  { key: "en", label: "English" },
  { key: "fr", label: "Français" },
] as const;

const OTHER_ISSUES = [
  { key: "numerical_mismatches", label: "數字不一致" },
  { key: "missing_caveats", label: "缺少但書" },
  { key: "overclaiming", label: "誇大" },
  { key: "other_issues", label: "其他問題" },
] as const;

function IssueList({ label, items }: { label: string; items: string[] }) {
  return (
    <>
      <p className="font-medium">
        {label}（{items.length}）
      </p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-text-primary">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </>
  );
}

function LanguageReport({ label, report }: { label: string; report: QaReport }) {
  // As the server and publish_gate.py read it: an unsupported claim is never a pass.
  const status = report.unsupported_claims.length > 0 ? "needs_review" : report.status;
  return (
    <details open={status === "needs_review"}>
      <summary className={`min-h-11 cursor-pointer rounded-md py-2 text-small text-text-secondary ${FOCUS_RING}`}>
        <span className="ml-1 inline-flex flex-wrap items-center gap-x-3 gap-y-1 align-middle">
          <span className="font-medium text-text-primary">{label}</span>
          <StatusBadge status={status} />
          <span className="font-mono">{report.score.toFixed(2)} 分</span>
        </span>
      </summary>
      <div className="max-w-prose space-y-4 break-words pb-4 pt-2 text-small text-text-secondary">
        {report.unsupported_claims.length > 0 && (
          <div className="rounded-md border border-warning bg-surface px-4 py-3 text-warning">
            <IssueList label="沒有來源支持的說法" items={report.unsupported_claims} />
          </div>
        )}
        {OTHER_ISSUES.filter(({ key }) => report[key].length > 0).map(({ key, label: issue }) => (
          <div key={key}>
            <IssueList label={issue} items={report[key]} />
          </div>
        ))}
        <p>{report.summary}</p>
      </div>
    </details>
  );
}

/** The automatic check of each language, with everything that needs a look already open. */
export default function QaReportPanel({ report }: { report: NewsDraftRecord["qa_report"] }) {
  const hasReport = LANGUAGES.some(({ key }) => report?.[key]);
  return (
    <section aria-labelledby="qa-heading">
      <h2 id="qa-heading" className="text-h4 text-text-primary">
        QA 報告
      </h2>
      <div className="mt-4">
        {hasReport ? (
          <div className="divide-y divide-border border-y border-border">
            {LANGUAGES.map(({ key, label }) => {
              const languageReport = report?.[key];
              return languageReport ? (
                <LanguageReport key={key} label={label} report={languageReport} />
              ) : (
                <p key={key} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-small">
                  <span className="font-medium text-text-primary">{label}</span>
                  <StatusBadge status="none" />
                  <span className="text-text-secondary">這個語言沒有檢查結果，請自行核對。</span>
                </p>
              );
            })}
          </div>
        ) : (
          <InlineAlert tone="warning" title="這份草稿沒有 QA 報告">
            請自行對照證據與來源，確認內容正確。
          </InlineAlert>
        )}
      </div>
    </section>
  );
}
