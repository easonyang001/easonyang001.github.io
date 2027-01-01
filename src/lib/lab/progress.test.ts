// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAB_LOBBY_SLUG, getLabNeighbors, getLabStation, labPath, labPathSlugs } from "../../data/labPath.ts";
import { labTools } from "../../data/labTools.ts";
import { projects } from "../../data/projects.ts";
import {
  completeLab,
  nextIncompleteLab,
  readCompletedLabs,
  readLabProgress,
  saveLabStep,
  subscribeLabProgress,
  writeLabProgress,
} from "./progress.ts";

const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf-8");

describe("lab path", () => {
  it("has five stations numbered in order", () => {
    expect(labPath.map((station) => station.number)).toEqual(["01", "02", "03", "04", "05"]);
  });

  it("places every published tool, except the lobby itself, on exactly one station", () => {
    const published = labTools.filter((tool) => tool.status === "published" && tool.slug !== LAB_LOBBY_SLUG);
    for (const tool of published) expect(getLabStation(tool.slug), tool.slug).not.toBeNull();
    expect([...labPathSlugs].sort()).toEqual(published.map((tool) => tool.slug).sort());
  });

  it("only lists tools that have their own route", () => {
    for (const slug of labPathSlugs) expect(appSource).toContain(`path="lab/${slug}"`);
  });

  it("walks forward through every tool once, without a cycle, and back again", () => {
    const walk = (start: string, direction: "next" | "previous") => {
      const visited: string[] = [];
      let slug: string | undefined = start;
      while (slug) {
        expect(visited, `cycle at ${slug}`).not.toContain(slug);
        visited.push(slug);
        slug = getLabNeighbors(slug)[direction]?.slug;
      }
      return visited;
    };
    expect(walk(labPathSlugs[0], "next")).toEqual(labPathSlugs);
    expect(walk(labPathSlugs[labPathSlugs.length - 1], "previous")).toEqual([...labPathSlugs].reverse());
  });

  it("has no neighbours for a slug that is not on the path", () => {
    expect(getLabNeighbors(LAB_LOBBY_SLUG)).toEqual({ previous: null, next: null });
    expect(getLabStation(LAB_LOBBY_SLUG)).toBeNull();
  });

  it("only links to research that exists", () => {
    for (const link of labPath.flatMap((station) => station.researchLinks)) {
      if (link.href.startsWith("/projects/")) {
        const project = projects.find((item) => `/projects/${item.slug}` === link.href);
        expect(project?.title).toBe(link.label);
      } else {
        expect(appSource).toContain(`path="${link.href.slice(1)}"`);
      }
    }
  });

  it("reaches each tool only from scene stations its learning station is shown at", () => {
    for (const station of labPath) {
      expect(station.sceneStations.length).toBeGreaterThan(0);
      for (const tool of station.tools) {
        expect(tool.sceneStations.length).toBeGreaterThan(0);
        for (const scene of tool.sceneStations) expect(station.sceneStations).toContain(scene);
      }
    }
  });
});

describe("lab progress", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("reads progress stored by LabNarrative before this module existed", () => {
    window.localStorage.setItem("mrama.lab.qubo.progress", '{"stepIndex":5,"completed":true}');
    window.localStorage.setItem("mrama.lab.circuit.progress", '{"stepIndex":2,"completed":false}');
    expect(readLabProgress("qubo")).toEqual({ stepIndex: 5, completed: true });
    expect(readLabProgress("circuit")).toEqual({ stepIndex: 2, completed: false });
    expect(readLabProgress("annealing")).toBeNull();
  });

  it("ignores malformed values", () => {
    for (const raw of ["{oops", "null", "3", "[]"]) {
      window.localStorage.setItem("mrama.lab.qubo.progress", raw);
      expect(readLabProgress("qubo"), raw).toBeNull();
    }
    window.localStorage.setItem("mrama.lab.qubo.progress", '{"stepIndex":"x","completed":"yes"}');
    expect(readLabProgress("qubo")).toEqual({ stepIndex: 0, completed: false });
  });

  it("writes the same key and shape", () => {
    expect(writeLabProgress("vqc", { stepIndex: 3, completed: false })).toBe(true);
    expect(window.localStorage.getItem("mrama.lab.vqc.progress")).toBe('{"stepIndex":3,"completed":false}');
  });

  it("completes a tool without losing its step", () => {
    writeLabProgress("vqc", { stepIndex: 3, completed: false });
    completeLab("vqc");
    completeLab("system-recovery");
    expect(readLabProgress("vqc")).toEqual({ stepIndex: 3, completed: true });
    expect(readLabProgress("system-recovery")).toEqual({ stepIndex: 0, completed: true });
  });

  it("keeps completion when a mission is restarted", () => {
    saveLabStep("vqc", 2, false);
    expect(readLabProgress("vqc")).toEqual({ stepIndex: 2, completed: false });
    saveLabStep("vqc", 4, true);
    saveLabStep("vqc", 0, false);
    expect(readLabProgress("vqc")).toEqual({ stepIndex: 0, completed: true });
  });

  it("finds the first unfinished tool in path order", () => {
    completeLab("bloch-sphere");
    completeLab("qubo");
    const completed = readCompletedLabs(labPathSlugs);
    expect(completed).toEqual(new Set(["bloch-sphere", "qubo"]));
    expect(nextIncompleteLab(labPathSlugs, completed)).toBe("circuit");
    expect(nextIncompleteLab(labPathSlugs, new Set(labPathSlugs))).toBeNull();
  });

  it("notifies subscribers until they unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLabProgress(listener);
    completeLab("vqc");
    window.dispatchEvent(new Event("storage"));
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    completeLab("vqc");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("does not throw when storage is blocked", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    expect(readLabProgress("vqc")).toBeNull();
    expect(completeLab("vqc")).toBe(false);
  });
});
