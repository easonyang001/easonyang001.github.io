// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { labPathSlugs } from "../../data/labPath.ts";
import LabNextStep from "./LabNextStep.tsx";
import LabShell from "./LabShell.tsx";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const nextStepLinks = (slug: string) => {
  act(() => root.render(<MemoryRouter><LabNextStep key={slug} slug={slug} /></MemoryRouter>));
  return [...host.querySelectorAll("a")].map((link) => link.getAttribute("href"));
};

describe("LabNextStep", () => {
  it("leads from the first tool to the last without looping", () => {
    const visited = [labPathSlugs[0]];
    while (visited.length < labPathSlugs.length) {
      visited.push(nextStepLinks(visited[visited.length - 1])[0]!.replace("/lab/", ""));
    }
    expect(visited).toEqual(labPathSlugs);
  });

  it("ends at the research station and the Lab", () => {
    const links = nextStepLinks(labPathSlugs[labPathSlugs.length - 1]);
    expect(host.textContent).toContain("Station 05");
    expect(links).toContain("/solutions");
    expect(links).toContain("/lab");
  });

  it("still offers the Lab for a tool that is not on the path", () => {
    expect(nextStepLinks("unknown")).toEqual(["/lab"]);
  });
});

describe("LabShell", () => {
  it("takes its heading and station from the Lab data", () => {
    act(() =>
      root.render(
        <MemoryRouter>
          <LabShell slug="annealing" stage={<p>stage</p>} controls={<p>controls</p>} />
        </MemoryRouter>,
      ),
    );
    expect([...host.querySelectorAll("h1")].map((heading) => heading.textContent)).toEqual(["Annealing Simulator"]);
    expect(host.textContent).toContain("03 / Optimization");
    expect(host.querySelector('nav[aria-label="Lab path"]')?.querySelectorAll("a").length).toBe(2);
  });
});
