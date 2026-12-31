import type { NewsDraftStatus } from "../../lib/admin/newsDrafts.ts";

export const NEWS_DRAFT_STATUS_CLASS: Record<NewsDraftStatus, string> = {
  draft: "text-text-muted",
  approved: "text-text-muted",
  published: "text-accent",
  rejected: "text-text-muted line-through",
};
