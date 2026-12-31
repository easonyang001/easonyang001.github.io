import { describe, it, expect } from "vitest";
import { dedupeNewsByTitle } from "./dedupe.ts";

const item = (slug: string, date: string, title: string) => ({ slug, date, title });

describe("dedupeNewsByTitle", () => {
  it("keeps unique titles untouched and in order", () => {
    const list = [item("a", "2026-01-02", "One"), item("b", "2026-01-01", "Two")];
    expect(dedupeNewsByTitle(list)).toEqual(list);
  });

  it("keeps the newest entry for a repeated title", () => {
    const list = [item("old", "2026-01-01", "Brief"), item("new", "2026-01-05", "Brief")];
    expect(dedupeNewsByTitle(list).map((i) => i.slug)).toEqual(["new"]);
  });

  it("breaks date ties with the later slug", () => {
    const list = [item("w32-f670", "2026-08-07", "Brief"), item("w32-84df", "2026-08-07", "Brief")];
    expect(dedupeNewsByTitle(list).map((i) => i.slug)).toEqual(["w32-f670"]);
  });

  it("matches titles after whitespace and width normalization", () => {
    const list = [item("a", "2026-01-01", "Brief  W32 "), item("b", "2026-01-01", "brief w32")];
    expect(dedupeNewsByTitle(list)).toHaveLength(1);
  });

  it("returns an empty list for empty input", () => {
    expect(dedupeNewsByTitle([])).toEqual([]);
  });
});
