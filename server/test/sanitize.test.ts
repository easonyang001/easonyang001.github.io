import { readFileSync } from "node:fs";
import { marked } from "marked";
import { describe, expect, it } from "vitest";
import { sanitizeRichText } from "../src/sanitize.js";

const DEEP_DIVE = `## 研究問題

內文

## Experimental Setup

| Item | Value |
|:-----|------:|
| Dataset | Not reported |
`;

describe("server sanitizeRichText", () => {
  it("keeps the headings and tables of a deep dive", async () => {
    const html = sanitizeRichText(await marked.parse(DEEP_DIVE));
    expect(html).toContain("<h2>研究問題</h2>");
    for (const tag of ["<table>", "<thead>", "<tbody>", "<tr>", "<th>Item</th>", "<td>Not reported</td>"]) {
      expect(html).toContain(tag);
    }
  });

  it("still strips scripts, handlers, styles and javascript: URLs", () => {
    const html = sanitizeRichText(
      '<h2 onclick="x()" style="color:red">t</h2><script>alert(1)</script>' +
        '<table style="width:1px"><tbody><tr><td onerror="x()"><a href="javascript:alert(1)">a</a>' +
        '<img src="x" onerror="x()"></td></tr></tbody></table>',
    );
    expect(html).toBe("<h2>t</h2><table><tbody><tr><td><a>a</a></td></tr></tbody></table>");
  });

  it("has the same allow-lists as the frontend", () => {
    const lists = (path: string) =>
      readFileSync(new URL(path, import.meta.url), "utf8").match(/^const ALLOWED_(TAGS|ATTR) = .*;$/gm);
    const server = lists("../src/sanitize.ts");
    expect(server).toHaveLength(2);
    expect(lists("../../src/lib/sanitize.ts")).toEqual(server);
  });
});
