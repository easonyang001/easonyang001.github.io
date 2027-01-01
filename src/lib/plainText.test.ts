import { describe, it, expect } from "vitest";
import { toPlainText } from "./plainText.ts";

describe("toPlainText", () => {
  it("returns empty string for empty input", () => {
    expect(toPlainText("")).toBe("");
    expect(toPlainText(undefined)).toBe("");
  });

  it("strips list markers and joins lines", () => {
    expect(toPlainText("- one\n- two\n* three\n1. four")).toBe("one two three four");
  });

  it("strips headings and emphasis", () => {
    expect(toPlainText("## Title\n**bold** and _it_ and *em* and `code`")).toBe(
      "Title bold and it and em and code",
    );
  });

  it("keeps link text and drops images", () => {
    expect(toPlainText("See ![fig](a.png)[閱讀更多](https://arxiv.org/abs/1)")).toBe("See 閱讀更多");
  });

  it("removes HTML tags and decodes basic entities", () => {
    expect(toPlainText("<p>A &amp; B</p><ul><li>x</li><li>y</li></ul>")).toBe("A & B x y");
  });

  it("leaves snake_case and arithmetic alone", () => {
    expect(toPlainText("use max_cut with 2*3 terms")).toBe("use max_cut with 2*3 terms");
  });
});
