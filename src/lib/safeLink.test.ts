import { describe, it, expect } from "vitest";
import { safeLinkHref } from "./safeLink.ts";

describe("safeLinkHref", () => {
  it("accepts https URLs", () => {
    expect(safeLinkHref("https://doi.org/10.1000/xyz")).toBe("https://doi.org/10.1000/xyz");
  });

  it("accepts site-internal paths", () => {
    expect(safeLinkHref("/papers/a.pdf")).toBe("/papers/a.pdf");
  });

  it("rejects empty and placeholder values", () => {
    expect(safeLinkHref(null)).toBeNull();
    expect(safeLinkHref(undefined)).toBeNull();
    expect(safeLinkHref("")).toBeNull();
    expect(safeLinkHref("   ")).toBeNull();
    expect(safeLinkHref("None")).toBeNull();
    expect(safeLinkHref("null")).toBeNull();
  });

  it("rejects local files, other schemes, and protocol-relative URLs", () => {
    expect(safeLinkHref("file:///C:/Users/x/paper.pdf")).toBeNull();
    expect(safeLinkHref("http://example.com")).toBeNull();
    expect(safeLinkHref("javascript:alert(1)")).toBeNull();
    expect(safeLinkHref("//evil.example.com/x")).toBeNull();
    expect(safeLinkHref("papers/a.pdf")).toBeNull();
    expect(safeLinkHref("https:papers/a.pdf")).toBeNull();
    expect(safeLinkHref("/\t/evil.example.com")).toBeNull();
    expect(safeLinkHref("C:\\Users\\x\\paper.pdf")).toBeNull();
  });
});
