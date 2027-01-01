import { describe, expect, it } from "vitest";
import type { NewsItem } from "../../types/index.ts";
import { getWeeklyQuestion } from "./weeklyQuestion.ts";

function entry(overrides: Partial<NewsItem>): NewsItem {
  return {
    slug: "weekly-quantum-paper-deep-dive-2026-w01-aaaaaaaa",
    date: "2026-01-01",
    category: "Research Update",
    title: "Deep dive",
    summary: "",
    content: null,
    coverImageUrl: null,
    relatedProjectSlug: null,
    relatedPublicationSlug: null,
    externalUrl: null,
    ...overrides,
  };
}

describe("getWeeklyQuestion", () => {
  it("returns null when there is no deep dive", () => {
    expect(getWeeklyQuestion([])).toBeNull();
    expect(getWeeklyQuestion([entry({ slug: "weekly-quantum-news-2026-w01-aaaaaaaa" })])).toBeNull();
  });

  it("picks the newest deep dive, and the later entry on the same date", () => {
    const slug = (id: string) => `weekly-quantum-paper-deep-dive-${id}`;
    const result = getWeeklyQuestion([
      entry({ slug: slug("b"), date: "2026-01-08" }),
      entry({ slug: slug("c"), date: "2026-01-08" }),
      entry({ slug: slug("a"), date: "2026-01-01" }),
      entry({ slug: "weekly-quantum-news-d", date: "2026-01-15" }),
    ]);
    expect(result?.href).toBe(`/news/${slug("c")}`);
  });

  it("keeps the title when the entry has no question, and skips the bare paper title", () => {
    expect(
      getWeeklyQuestion([
        entry({
          title: "論文精讀｜第33週",
          summary: "論文名稱  \n研究問題探討了奇偶映射。作者使用有限大小計算。\n[閱讀更多](https://arxiv.org/abs/1)（預印本。）",
        }),
      ]),
    ).toMatchObject({ headline: "論文精讀｜第33週", line: "研究問題探討了奇偶映射。" });
  });

  it("uses a question from the summary, without its label or repeating it", () => {
    expect(
      getWeeklyQuestion([entry({ summary: "- Paper title\n  研究問題：如何有效路由？\n  方法：建立管道。" })]),
    ).toMatchObject({ headline: "如何有效路由？", line: "方法：建立管道。" });
  });

  it("prefers a question title and does not split on decimals", () => {
    expect(
      getWeeklyQuestion([entry({ title: "A shorter circuit?", summary: "Error falls to 0.5 in simulation. More." })]),
    ).toMatchObject({ headline: "A shorter circuit?", line: "Error falls to 0.5 in simulation." });
  });

  it("uses questionTitle first, and does not restate the question below it", () => {
    const summary = "研究問題：如何有效路由？方法：建立管道。";
    expect(getWeeklyQuestion([entry({ summary, questionTitle: "更短的電路？" })])).toMatchObject({
      headline: "更短的電路？",
      line: "方法：建立管道。",
    });
    expect(getWeeklyQuestion([entry({ summary, questionTitle: " " })])?.headline).toBe("如何有效路由？");
  });

  it("omits the line when the summary has no complete sentence", () => {
    expect(getWeeklyQuestion([entry({ summary: "量子週報" })])?.line).toBeNull();
  });
});
