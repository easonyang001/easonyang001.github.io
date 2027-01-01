// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { news } from "../data/news.ts";
import NewsDetailPage from "./NewsDetailPage.tsx";

const SLUG = "weekly-quantum-paper-deep-dive-2026-w01-aaaaaaaa";
const translation = (name: string, labels: [string, string]) => ({
  title: `[SAMPLE] ${name} title`,
  summary: `[SAMPLE] ${name} lead`,
  content:
    `<h3>${name} paper</h3><ul><li>${labels[0]}: a</li><li>${labels[1]}: b ` +
    '<a href="https://arxiv.org/abs/0000.00000">Read more</a></li></ul>',
});
const ZH = translation("zh", ["方法", "限制"]);
const EN = translation("en", ["Method", "Limits"]);
const FR = translation("fr", ["Méthode", "Limites"]);

let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function open(content: string) {
  // The page reads this array; the change stays in this file's module instance.
  news.splice(0, news.length, {
    slug: SLUG,
    date: "2026-01-05",
    category: "Research Update",
    title: "[SAMPLE] row title",
    summary: "[SAMPLE] row lead",
    content,
    coverImageUrl: null,
    relatedProjectSlug: null,
    relatedPublicationSlug: null,
    externalUrl: null,
  });
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[`/news/${SLUG}`]}>
        <Routes>
          <Route path="/news/:slug" element={<NewsDetailPage />} />
        </Routes>
      </MemoryRouter>,
    ),
  );
}

const published = (translations: object) =>
  JSON.stringify({ format: "mrama-deep-dive-v1", contentType: "html", translations });
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Article language"] button')];
const labels = () => buttons().map((button) => button.textContent);
const title = () => host.querySelector("h1")!.textContent;
const article = () => host.querySelector("article")!;

describe("the language of a deep dive", () => {
  it("starts in Chinese and switches title, lead and body together", async () => {
    await open(published({ "zh-TW": ZH, en: EN, fr: FR }));
    expect(labels()).toEqual(["中文", "English", "Français"]);
    expect(title()).toBe(ZH.title);
    expect(article().lang).toBe("zh-TW");
    expect(article().textContent).toContain("預印本");

    await act(async () => buttons()[1].click());
    expect(buttons()[1].getAttribute("aria-pressed")).toBe("true");
    expect(title()).toBe(EN.title);
    expect(host.querySelector("header")!.textContent).toContain(EN.summary);
    expect(article().lang).toBe("en");
    expect(article().querySelector("h2")!.textContent).toBe("en paper");
    expect([...article().querySelectorAll("h3")].map((h) => h.textContent)).toEqual(["Method", "Limits"]);
    expect(article().textContent).toContain("Preprint");

    await act(async () => buttons()[2].click());
    expect(article().lang).toBe("fr");
    expect(article().textContent).toContain("Prépublication");
  });

  it("offers only the languages that are complete", async () => {
    await open(published({ "zh-TW": ZH, en: { ...EN, content: "" }, fr: FR }));
    expect(labels()).toEqual(["中文", "Français"]);
  });

  it("shows the only language there is, without a switch", async () => {
    await open(published({ en: EN }));
    expect(buttons()).toEqual([]);
    expect(title()).toBe(EN.title);
    expect(article().lang).toBe("en");
  });

  it("still shows the Chinese-only entries published as HTML", async () => {
    await open(ZH.content);
    expect(buttons()).toEqual([]);
    expect(title()).toBe("[SAMPLE] row title");
    expect(article().lang).toBe("zh-TW");
    expect(article().querySelector("h2")!.textContent).toBe("zh paper");
  });
});
