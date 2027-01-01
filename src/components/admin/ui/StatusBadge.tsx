import { Archive, Check, CircleDashed, Clock, GitPullRequest, Minus, TriangleAlert, Undo2, X, type LucideIcon } from "lucide-react";
import type { AuditResult } from "../../../lib/admin/audit.ts";
import type { DraftStatus } from "../../../lib/admin/content.ts";
import type { NewsDraftStatus, QaReport, QaStatus } from "../../../lib/admin/newsDrafts.ts";
import type { ContentSync, PullStatus } from "../../../lib/admin/publishing.ts";

type Status = DraftStatus | NewsDraftStatus | QaReport["status"] | QaStatus | PullStatus | ContentSync["state"] | AuditResult;

const NEUTRAL = "border-border text-text-secondary";
const ACTIVE = "border-transparent bg-accent-subtle text-accent-hover";
const WARNING = "border-warning text-warning";

const STATUSES: Record<Status, { label: string; Icon: LucideIcon; className: string }> = {
  draft: { label: "草稿", Icon: CircleDashed, className: NEUTRAL },
  approved: { label: "發布中", Icon: Clock, className: ACTIVE },
  published: { label: "已發布", Icon: Check, className: ACTIVE },
  rejected: { label: "已退回", Icon: Undo2, className: NEUTRAL },
  archived: { label: "已封存", Icon: Archive, className: NEUTRAL },
  pass: { label: "檢查通過", Icon: Check, className: NEUTRAL },
  needs_review: { label: "需檢查", Icon: TriangleAlert, className: WARNING },
  auto_merge: { label: "等待自動合併", Icon: Clock, className: ACTIVE },
  manual_merge: { label: "需人工合併", Icon: GitPullRequest, className: NEUTRAL },
  overdue: { label: "未自動合併", Icon: TriangleAlert, className: WARNING },
  in_sync: { label: "已同步", Icon: Check, className: NEUTRAL },
  pending_changes: { label: "尚未送出", Icon: CircleDashed, className: NEUTRAL },
  pr_open: { label: "PR 待合併", Icon: GitPullRequest, className: ACTIVE },
  success: { label: "成功", Icon: Check, className: NEUTRAL },
  failure: { label: "失敗", Icon: X, className: "border-danger text-danger" },
  none: { label: "無報告", Icon: Minus, className: NEUTRAL },
};

interface StatusBadgeProps {
  status: Status;
  /** Overrides the wording, e.g. a news draft awaiting review is "待審". */
  label?: string;
}

export default function StatusBadge({ status, label }: StatusBadgeProps) {
  const { label: defaultLabel, Icon, className } = STATUSES[status];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 font-mono text-small ${className}`}
    >
      <Icon size={12} aria-hidden="true" />
      {label ?? defaultLabel}
    </span>
  );
}
