// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { describeSource, labelBriefItems, splitAtHeadings, weekRangeFromSlug } from "./briefItems.ts";

const toBody = (html: string) => new DOMParser().parseFromString(html, "text/html").body;
const label = (html: string) => toBody(labelBriefItems(html, "en"));

describe("describeSource", () => {
  it("names a source only from its URL", () => {
    expect(describeSource("https://arxiv.org/abs/2608.12213v1")).toEqual({ label: "arXiv:2608.12213v1", isPreprint: true });
    expect(describeSource("https://arxiv.org/pdf/quant-ph/9508027.pdf")?.label).toBe("arXiv:quant-ph/9508027");
    expect(describeSource("https://news.google.com/rss/articles/x?oc=5")).toEqual({ label: "Google News", isPreprint: false });
    expect(describeSource("https://www.example.org/a")?.label).toBe("example.org");
    expect(describeSource("mailto:a@example.org")).toBeNull();
    expect(describeSource("nonsense")).toBeNull();
  });
});

describe("weekRangeFromSlug", () => {
  const range = (slug: string) => {
    const week = weekRangeFromSlug(slug);
    return week && [week.start, week.end].map((date) => date.toISOString().slice(0, 10));
  };
  it("returns the ISO week", () => {
    expect(range("weekly-quantum-news-2026-w33-31a07596")).toEqual(["2026-08-10", "2026-08-16"]);
    expect(range("weekly-quantum-news-2026-w01")).toEqual(["2025-12-29", "2026-01-04"]);
    expect(range("weekly-quantum-news-2027-w01")).toEqual(["2027-01-04", "2027-01-10"]);
    expect(range("some-news")).toBeNull();
  });
});

describe("labelBriefItems", () => {
  it("names the source of a 'read more' link and marks preprints", () => {
    const body = label('<ul><li><p><strong>T</strong><br>Text $p \\geq 2$ <a href="https://arxiv.org/abs/1234.5678">Read more</a></p></li></ul>');
    expect(body.querySelector(".brief-item-type")?.textContent).toBe("Preprint");
    expect(body.querySelector(".brief-item-title")?.textContent).toBe("T");
    expect(body.querySelector("a")?.textContent).toBe("arXiv:1234.5678 ↗");
    expect(body.textContent).toContain("$p \\geq 2$");
  });

  it("moves a linked headline's source into a link of its own, without a type it cannot know", () => {
    const body = label('<ul><li><a href="https://news.google.com/x">Headline</a>: text</li></ul>');
    expect(body.querySelector("strong")?.textContent).toBe("Headline");
    expect(body.querySelectorAll("a")).toHaveLength(1);
    expect(body.querySelector("a")?.textContent).toBe("Google News ↗");
    expect(body.querySelector(".brief-item-type")).toBeNull();
  });

  it("makes one item per h3 and leaves its bullets alone", () => {
    const body = label("<h3>A</h3><ul><li>x</li><li>y</li></ul><h3>B</h3><p>z</p>");
    expect([...body.querySelectorAll(".brief-item")].map((item) => item.textContent)).toEqual(["Axy", "Bz"]);
  });

  it("keeps descriptive link texts inside a sentence", () => {
    expect(label('<ul><li>See <a href="https://example.org/">the notice</a></li></ul>').querySelector("a")?.textContent).toBe("the notice");
  });
});

it("splitAtHeadings separates the intro from the sections", () => {
  expect(splitAtHeadings("Issue\n<p>Intro</p><h3>One</h3><p>a</p><h3>Two</h3><p>b</p>")).toEqual({
    intro: "Issue\n<p>Intro</p>",
    sections: [
      { label: "One", html: "<p>a</p>" },
      { label: "Two", html: "<p>b</p>" },
    ],
  });
});
