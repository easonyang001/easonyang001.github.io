import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { LAB_LOBBY_SLUG, labPath } from "../../data/labPath.ts";
import { labTools } from "../../data/labTools.ts";
import LabPathList from "./LabPathList.tsx";

const html = renderToStaticMarkup(
  <MemoryRouter>
    <LabPathList />
  </MemoryRouter>
);
const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);

it("links every published tool and research page exactly once", () => {
  const tools = labTools.filter((tool) => tool.status === "published" && tool.slug !== LAB_LOBBY_SLUG);
  const research = labPath.flatMap((station) => station.researchLinks);
  expect([...hrefs].sort()).toEqual([...tools.map((tool) => `/lab/${tool.slug}`), ...research.map((link) => link.href)].sort());
  for (const link of research) expect(html).toContain(link.label);
});

it("marks one starting point when there is no progress", () => {
  expect(html.match(/Start here/g)).toHaveLength(1);
});
