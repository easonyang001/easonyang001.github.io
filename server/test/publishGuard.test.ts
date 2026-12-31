import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { news } from "../../src/data/news.js";
import { people } from "../../src/data/people.js";
import { projects } from "../../src/data/projects.js";
import { publications } from "../../src/data/publications.js";
import { projectsToTypeScript } from "../src/contentConverters.js";
import { extractSlugs, findRemovedSlugs } from "../src/publishGuard.js";

const file = (body: string) => `import type { X } from "../types/index.ts";\n\nexport const x: X[] = [${body}];\n`;

describe("extractSlugs", () => {
  it.each(Object.entries({ news, people, projects, publications }))("matches the real %s file", (name, items) => {
    const source = readFileSync(new URL(`../../src/data/${name}.ts`, import.meta.url), "utf8");
    expect(extractSlugs(source)).toEqual(items.map((item) => item.slug));
  });

  it("reads generator output, including text that looks like a slug", () => {
    const row = {
      project_id: "a",
      title: 'x", slug: "fake',
      year: 2026,
      project_status: "Active",
      summary: "{ slug: \"fake\" }\n// ] \\",
      cover_image_url: null,
      technologies: ["slug", "["],
      research_areas: [],
    };
    expect(extractSlugs(projectsToTypeScript([row, { ...row, project_id: "b" }]))).toEqual(["a", "b"]);
    expect(extractSlugs(projectsToTypeScript([]))).toEqual([]);
  });

  it("accepts hand-edited formatting", () => {
    const source = file(`{ slug: 'a', n: { slug: "nested" } }, // { slug: "comment" }\n { "slug": \`b\` },`);
    expect(extractSlugs(source)).toEqual(["a", "b"]);
  });

  it.each([
    ["empty content", ""],
    ["no array", "export const x = 1;"],
    ["computed slug", file("{ slug: makeSlug() }")],
    ["missing slug", file(`{ title: "slug" }`)],
    ["spread entries", file(`...older, { slug: "a" }`)],
    ["unclosed array", `export const x = [{ slug: "a" }`],
    ["unclosed string", file(`{ slug: "a }`)],
  ])("throws on %s", (_name, source) => {
    expect(() => extractSlugs(source)).toThrow();
  });
});

describe("findRemovedSlugs", () => {
  it("lists only slugs that disappear", () => {
    const current = file(`{ slug: "a" }, { slug: "b" }, { slug: "c" }`);
    expect(findRemovedSlugs(current, file(`{ slug: "new" }, { slug: "b" }`))).toEqual(["a", "c"]);
    expect(findRemovedSlugs(current, current)).toEqual([]);
  });
});
