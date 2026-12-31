// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { renderMath, splitMath } from "./renderMath.ts";

const math = (text: string) => splitMath(text).filter((segment) => segment.type !== "text");

describe("splitMath", () => {
  it("splits inline $…$ out of the surrounding text", () => {
    expect(splitMath("depth $p \\geq 2$ is hard")).toEqual([
      { type: "text", value: "depth ", raw: "depth " },
      { type: "inline", value: "p \\geq 2", raw: "$p \\geq 2$" },
      { type: "text", value: " is hard", raw: " is hard" },
    ]);
  });

  it("recognises every supported delimiter", () => {
    expect(math("$$a = b$$ \\[c\\] \\(d\\) $e_1$").map(({ type, value }) => [type, value])).toEqual([
      ["display", "a = b"],
      ["display", "c"],
      ["inline", "d"],
      ["inline", "e_1"],
    ]);
  });

  it.each([
    "raised $5 million, then $3 billion",
    "from $5 = NT$160 to $6",
    "$5–$10 per shot_count",
    "only one $x_1 here",
    "$ x_1 $",
    "US$5 and NT$160$",
    "costs \\$x and y\\$",
    "open $x\n\ny$",
    "$$a\n\nb$$",
    "no formula",
  ])("leaves %j as text", (text) => {
    expect(math(text)).toEqual([]);
  });

  it.each([
    ["$n$", "n"],
    ["深度$p$的", "p"],
    ["$$\na_1\\\\\nb\n$$", "a_1\\\\\nb"],
    ["$\\{a\\}$", "\\{a\\}"],
    ["is$$x$$", "x"],
  ])("finds the formula in %j", (text, tex) => {
    expect(math(text).map(({ value }) => value)).toEqual([tex]);
  });

  it("still finds a formula that follows a price", () => {
    expect(math("a $5M/$x_1$ ratio").map(({ value }) => value)).toEqual(["x_1"]);
  });
});

describe("renderMath", () => {
  const render = async (html: string) => {
    const root = document.createElement("div");
    root.innerHTML = html;
    await renderMath(root);
    return root;
  };

  it("renders formulas and is idempotent", async () => {
    const root = await render("<p>a $p \\geq 2$ b</p><p>$$x_1 = 2$$</p>");
    expect(root.querySelectorAll(".katex")).toHaveLength(2);
    expect(root.querySelectorAll(".katex-display")).toHaveLength(1);
    const once = root.innerHTML;
    await renderMath(root);
    expect(root.innerHTML).toBe(once);
  });

  it("skips code and links", async () => {
    const html = '<p><code>$x_1$</code> <a href="https://example.com">$x_2$</a></p>';
    expect((await render(html)).innerHTML).toBe(html);
  });

  it("keeps the original text when the TeX does not parse", async () => {
    expect((await render("<p>a $\\frac{1$ b</p>")).textContent).toBe("a $\\frac{1$ b");
  });

  it("does not create links from \\href", async () => {
    expect((await render("<p>$\\href{javascript:alert(1)}{x}$</p>")).querySelector("a")).toBeNull();
  });

  it("does nothing once aborted", async () => {
    const root = document.createElement("div");
    root.innerHTML = "<p>$x_1$</p>";
    await renderMath(root, AbortSignal.abort());
    expect(root.innerHTML).toBe("<p>$x_1$</p>");
  });
});
