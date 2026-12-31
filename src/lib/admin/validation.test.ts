import { describe, expect, it } from "vitest";
import type { ContentType } from "./content.ts";
import { CONTENT_TYPES } from "./contentFields.ts";
import { validateContent } from "./validation.ts";

const errorFor = (type: ContentType, key: string, value: unknown) => validateContent(type, { [key]: value })[key];

describe("validateContent", () => {
  it("reports every empty required field of a new item, and nothing else", () => {
    for (const { key, fields, emptyItem } of CONTENT_TYPES) {
      const item = emptyItem();
      const expected = fields.filter((f) => f.required && item[f.key] === "").map((f) => f.key);
      const errors = validateContent(key, item);
      expect(Object.keys(errors)).toEqual(expected);
      expect(new Set(Object.values(errors))).toEqual(new Set(["此欄位為必填"]));
    }
  });

  it("slug: lowercase letters, digits and hyphens", () => {
    expect(errorFor("news", "news_id", "a-slug-1")).toBeUndefined();
    for (const v of ["Upper", "a b", "a_b", "中文"]) expect(errorFor("news", "news_id", v)).toContain("小寫英文字母");
  });

  it("date: a real day as YYYY-MM-DD", () => {
    expect(errorFor("news", "date", "2026-12-31")).toBeUndefined();
    for (const v of ["2026/12/31", "2026-1-1", "2026-13-45", "2026-02-30"]) expect(errorFor("news", "date", v)).toContain("YYYY-MM-DD");
  });

  it("year: a required integer from 1900 to 2100", () => {
    expect(errorFor("projects", "year", 2026)).toBeUndefined();
    for (const v of [2026.5, NaN, "2026", 0, 1899, 2101]) expect(errorFor("projects", "year", v)).toContain("整數年份");
    for (const v of ["", null, undefined]) expect(errorFor("projects", "year", v)).toBe("此欄位為必填");
  });

  it("length: news title 200, news summary 500", () => {
    expect(errorFor("news", "title", "a".repeat(200))).toBeUndefined();
    expect(errorFor("news", "title", "a".repeat(201))).toBe("最多 200 個字元，目前 201 個");
    expect(errorFor("news", "summary", "a".repeat(500))).toBeUndefined();
    expect(errorFor("news", "summary", "a".repeat(501))).toContain("最多 500 個字元");
  });

  it("options: only values from the list", () => {
    expect(errorFor("projects", "project_status", "On Hold")).toBeUndefined();
    expect(errorFor("projects", "project_status", "Paused")).toContain("清單");
  });

  it.each<[ContentType, string]>([
    ["news", "external_url"],
    ["news", "cover_image_url"],
    ["projects", "cover_image_url"],
    ["people", "avatar_url"],
    ["people", "github_url"],
    ["people", "scholar_url"],
    ["people", "linkedin_url"],
    ["publications", "pdf_url"],
    ["publications", "doi"],
    ["publications", "code_url"],
  ])("URL: %s.%s is https, a site path, or empty", (type, key) => {
    for (const v of ["https://example.org/a", "/lab", "", null, undefined]) {
      expect(errorFor(type, key, v)).toBeUndefined();
    }
    for (const v of ["None", "file:///C:/a.pdf", "http://example.org", "//example.org", "javascript:alert(1)"]) {
      expect(errorFor(type, key, v)).toContain("https://");
    }
  });

  it("email: a plausible address or empty", () => {
    for (const v of ["a@example.org", "", null]) expect(errorFor("people", "email", v)).toBeUndefined();
    for (const v of ["None", "a@b", "a b@example.org"]) expect(errorFor("people", "email", v)).toContain("電子郵件");
  });
});
