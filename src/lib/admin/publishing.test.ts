import { describe, expect, it } from "vitest";
import { describePull, formatAge } from "./publishing.ts";

const NOW = Date.parse("2027-01-01T12:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const describeBranch = (branch: string | undefined, minutes = 5) =>
  describePull({ number: 1, title: "[SAMPLE]", url: "https://example.test", branch, createdAt: ago(minutes) }, NOW);

describe("describePull", () => {
  it.each([
    ["content/news-1767000000000", "後台 News", "auto_merge"],
    ["news/publish-2026-W53", "每週 News", "auto_merge"],
    ["digest/2026-W53", "arXiv Digest", "auto_merge"],
    ["content/projects-1767000000000", "Projects", "manual_merge"],
    ["content/people-1767000000000", "People", "manual_merge"],
    ["content/publications-1767000000000", "Publications", "manual_merge"],
    ["content/news-rewrite", "其他", "manual_merge"],
    [undefined, "其他", "manual_merge"],
  ])("%s is %s, %s", (branch, kind, status) => {
    expect(describeBranch(branch)).toEqual({ kind, status });
  });

  it("flags only an auto-merging PR that is still open after an hour", () => {
    expect(describeBranch("digest/2026-W53", 60).status).toBe("auto_merge");
    expect(describeBranch("digest/2026-W53", 61).status).toBe("overdue");
    expect(describeBranch("content/people-1", 61).status).toBe("manual_merge");
  });
});

it.each([
  [-5, "剛剛"],
  [0, "剛剛"],
  [59, "59 分鐘前"],
  [60, "1 小時前"],
  [60 * 24 - 1, "23 小時前"],
  [60 * 24 * 3, "3 天前"],
])("formats an age of %i minutes as %s", (minutes, text) => {
  expect(formatAge(ago(minutes), NOW)).toBe(text);
});
