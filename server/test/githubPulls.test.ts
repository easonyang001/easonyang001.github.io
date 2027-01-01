import { afterEach, expect, it, vi } from "vitest";

vi.hoisted(() => {
  Object.assign(process.env, { GITHUB_TOKEN: "test-only-token", GITHUB_OWNER: "Owner", GITHUB_REPO: "repo" });
});
import { listOpenPulls } from "../src/github.js";

afterEach(() => vi.unstubAllGlobals());

const raw = (number: number, ref: string, title = "[SAMPLE]", repo: string | null = "owner/repo") => ({
  number,
  title,
  html_url: `https://example.test/pull/${number}`,
  created_at: "2027-01-01T00:00:00Z",
  head: { ref, repo: repo && { full_name: repo } },
});

it("lists this repository's publishing PRs with their branch", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json([
      raw(1, "content/news-1767000000000"),
      raw(2, "news/publish-2026-W53"),
      raw(3, "digest/2026-W53"),
      raw(4, "some-branch", "content: edited by hand"),
      raw(5, "feat/lab", "feat: unrelated"),
      raw(6, "content/news-1767000000001", "content: update news", "someone/repo"),
      raw(7, "digest/2026-W53", "[SAMPLE]", null),
    ])
  );
  const pulls = await listOpenPulls();
  expect(pulls.map((pr) => pr.number)).toEqual([1, 2, 3, 4]);
  expect(pulls[0]).toEqual({
    number: 1,
    title: "[SAMPLE]",
    url: "https://example.test/pull/1",
    branch: "content/news-1767000000000",
    createdAt: "2027-01-01T00:00:00Z",
  });
});
