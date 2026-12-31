import { describe, expect, it } from "vitest";
import { renderWeeklyBrief, type WeeklyBrief } from "../src/weeklyBrief.js";

async function render(markdown: string): Promise<string> {
  const translation = {
    title: "[SAMPLE] Title",
    summary: "[SAMPLE] Summary",
    sections: { weeklyNews: markdown, selectedPapers: "x", literatureDeepDive: "x" },
    conceptOfTheWeek: markdown,
  };
  const brief: WeeklyBrief = {
    format: "mrama-weekly-brief-v1",
    contentType: "markdown",
    translations: { "zh-TW": translation, en: translation, fr: translation },
  };
  const { en } = (await renderWeeklyBrief(brief)).translations;
  expect(en.conceptOfTheWeek).toBe(en.sections.weeklyNews);
  return en.sections.weeklyNews.trim();
}

describe("renderWeeklyBrief TeX", () => {
  it.each([
    String.raw`$x_i \geq 2$`,
    String.raw`$$\sum_{i} x_i$$`,
    String.raw`\(a\_b\)`,
    String.raw`\[ \{a_1, a_2\} \\ b^* c^* \]`,
    "$$\na_1\n- b_1\n= c\\\\\nd\n$$",
    "$n$",
  ])("keeps %j unchanged", async (tex) => {
    expect(await render(tex)).toBe(`<p>${tex}</p>`);
  });

  it("still renders the markdown around formulas", async () => {
    expect(await render(String.raw`**bound $x^*_i$** and _all_ $y_i$，[$z_1$ paper](https://example.org)`)).toBe(
      String.raw`<p><strong>bound $x^*_i$</strong> and <em>all</em> $y_i$，<a href="https://example.org">$z_1$ paper</a></p>`,
    );
  });

  it("keeps a pipe inside a formula in one table cell", async () => {
    const html = await render("| a | b |\n|---|---|\n| $|\\psi_1\\rangle$ | c |");
    // The sanitizer strips table tags, so cells end up on separate lines.
    expect(html.split("\n")).toContain("$|\\psi_1\\rangle$");
  });

  it.each([
    ["USD 5 _million_", "<p>USD 5 <em>million</em></p>"],
    ["from $5 _million_ to $3 billion", "<p>from $5 <em>million</em> to $3 billion</p>"],
    ["$5 _or_ US$6, $7-$8", "<p>$5 <em>or</em> US$6, $7-$8</p>"],
    ["a lone $ and _text_", "<p>a lone $ and <em>text</em></p>"],
    ["open $x _a_\n\n_b_ y$", "<p>open $x <em>a</em></p>\n<p><em>b</em> y$</p>"],
    ["open $x _a_\r\n\r\n_b_ y$", "<p>open $x <em>a</em></p>\n<p><em>b</em> y$</p>"],
    ["`$a` _b_ `c$`", "<p><code>$a</code> <em>b</em> <code>c$</code></p>"],
    [String.raw`\$x _a_ y\$`, "<p>$x <em>a</em> y$</p>"],
  ])("does not treat %j as a formula", async (markdown, html) => {
    expect(await render(markdown)).toBe(html);
  });

  it("escapes HTML inside a formula", async () => {
    expect(await render("$a<b & c$ $<img src=x onerror=alert(1)>$")).toBe(
      "<p>$a&lt;b &amp; c$ $&lt;img src=x onerror=alert(1)&gt;$</p>",
    );
  });

  it("does not let a formula break out of an attribute", async () => {
    const html = await render('<a href="$x" onclick="alert(1)$">t</a>');
    expect(html).not.toMatch(/<a[^>]*\sonclick=/);
  });
});
