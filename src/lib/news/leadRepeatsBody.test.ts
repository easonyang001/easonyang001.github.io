import { describe, expect, it } from "vitest";
import { leadRepeatsBody } from "./leadRepeatsBody.ts";

describe("leadRepeatsBody", () => {
  it("matches a lead equal to, or a prefix of, the first paragraph", () => {
    expect(leadRepeatsBody("One two.", "<p>One two.</p>")).toBe(true);
    expect(leadRepeatsBody("One two…", "<p>One <em>two</em> three.</p>")).toBe(true);
  });

  it("ignores whitespace, punctuation and list markers", () => {
    expect(leadRepeatsBody("- 標題\n- 問題:如何？", "<h3>標題</h3>\n<ul><li>問題：如何?</li></ul>")).toBe(true);
  });

  it("looks past the body's first heading", () => {
    expect(leadRepeatsBody("One two.", "<h2>Title</h2><p>One two. More.</p>")).toBe(true);
  });

  it("keeps a lead that differs, continues past the body, or is empty", () => {
    expect(leadRepeatsBody("Another summary.", "<p>One two.</p>")).toBe(false);
    expect(leadRepeatsBody("One two three.", "<p>One two.</p>")).toBe(false);
    expect(leadRepeatsBody("Later text.", "<p>One two.</p><p>Later text.</p>")).toBe(false);
    expect(leadRepeatsBody(" ", "<p>One two.</p>")).toBe(false);
  });

  it("matches a deep-dive summary that covers heading, paragraph and source link", () => {
    const lead = "奇偶映射  \n研究問題探討了性能。  \n[閱讀更多](https://arxiv.org/abs/2608.12213)（預印本。）";
    const body =
      '<h3>奇偶映射</h3>\n<p>研究問題探討了性能。<br><a href="https://arxiv.org/abs/2608.12213">閱讀更多</a>（預印本。）</p>\n<h3>下一篇</h3>';
    expect(leadRepeatsBody(lead, body)).toBe(true);
  });

  it("does not count loose text before the first element as a paragraph", () => {
    expect(leadRepeatsBody("量子週報（2026-W32）", "量子週報（2026-W32）\n<p>本週的研究。</p>")).toBe(false);
  });
});
