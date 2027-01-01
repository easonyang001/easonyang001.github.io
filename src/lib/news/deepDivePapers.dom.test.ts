// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { news } from "../../data/news.ts";
import { sanitizeRichText } from "../sanitize.ts";
import { parseDeepDive } from "./deepDiveDocument.ts";
import { readDeepDivePapers } from "./deepDivePapers.ts";

const text = (html: string) =>
  (new DOMParser().parseFromString(html, "text/html").body.textContent ?? "").replace(/\s+/g, "");

describe("readDeepDivePapers", () => {
  it("splits a list entry into its labelled lines", () => {
    expect(
      readDeepDivePapers("<ul><li><p><strong>Title</strong><br>研究問題：如何？<br>方法：用 <em>A</em>：B。 </p>\n</li></ul>"),
    ).toEqual([
      {
        titleHtml: "Title",
        source: null,
        points: [
          { label: "研究問題", html: "如何？" },
          { label: "方法", html: "用 <em>A</em>：B。" },
        ],
        bodyHtml: "",
      },
    ]);
  });

  it("splits a labelled list under a heading", () => {
    const papers = readDeepDivePapers("<h3>A</h3><ul><li>方法：x</li><li>限制：y</li></ul><h3>B</h3><p>z</p>");
    expect(papers?.map((paper) => paper.points.map((point) => point.label))).toEqual([["方法", "限制"], []]);
    expect(papers?.[1].bodyHtml).toBe("<p>z</p>");
  });

  it("does not split text when a line has no label", () => {
    const [paper] = readDeepDivePapers("<h3>A</h3><ul><li>方法：x</li><li>沒有標籤</li></ul>")!;
    expect(paper.points).toEqual([]);
    expect(text(paper.bodyHtml)).toBe("方法：x沒有標籤");
  });

  it("moves the source link out of the text", () => {
    const [paper] = readDeepDivePapers(
      '<h3>A</h3><p>x<br><a href="https://arxiv.org/abs/2608.12213">閱讀更多</a>（預印本）</p>',
    )!;
    expect(paper.source).toEqual({
      href: "https://arxiv.org/abs/2608.12213",
      label: "arXiv:2608.12213",
      isPreprint: true,
    });
    expect(paper.bodyHtml).toBe("<p>x<br>（預印本）</p>");
  });

  it("leaves other shapes alone", () => {
    expect(readDeepDivePapers("")).toBeNull();
    expect(readDeepDivePapers("<p>intro</p><h3>A</h3><p>x</p>")).toBeNull();
    expect(readDeepDivePapers("<ul><li>plain</li></ul>")).toBeNull();
  });

  const published = news.filter((item) => item.slug.startsWith("weekly-quantum-paper-deep-dive-"));
  const contents = published.flatMap(({ slug, content }) => {
    const translations = parseDeepDive(content);
    if (!translations) return [[slug, content ?? ""]];
    return Object.entries(translations).map(([language, translation]) => [`${slug} (${language})`, translation.content]);
  });
  it.each(contents)("keeps every word of %s", (_, content) => {
    const papers = readDeepDivePapers(sanitizeRichText(content));
    if (!papers) return;
    const shown = papers
      .map((paper) => {
        const points = paper.points.map((point) => `${point.label}：${point.html}`).join("");
        return paper.titleHtml + points + paper.bodyHtml;
      })
      .join("");
    expect(text(shown)).toBe(text(content).replace(/閱讀更多|readmore|lireplus|lirelasuite|ensavoirplus/gi, ""));
  });
});
