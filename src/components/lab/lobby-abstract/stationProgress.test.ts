import { expect, it } from "vitest";
import { labPath, labPathSlugs } from "../../../data/labPath.ts";
import { nextIncompleteLab } from "../../../lib/lab/progress.ts";
import { stationProgress, type PathProgress } from "./stationProgress.ts";

const station = (...slugs: string[]) => ({
  tools: slugs.map((slug) => ({ slug, role: "tool" as const, sceneStations: [] })),
});
const path = (completed: string[], next: string | null, started = true): PathProgress => ({
  completed: new Set(completed),
  next,
  started,
});

it("counts finished tools and continues at the first unfinished one", () => {
  expect(stationProgress(station("a", "b", "c"), path(["a", "c"], "b"))).toEqual({
    label: "2 / 3 tools done",
    spoken: "2 of 3 tools done",
    done: false,
    cue: "Continue",
    slug: "b",
  });
});

it("says where to start before any progress, and uses the singular for one tool", () => {
  expect(stationProgress(station("a"), path([], "a", false))).toMatchObject({
    label: "0 / 1 tool done",
    done: false,
    cue: "Start here",
  });
});

it("gives a finished station no cue and links back to its first tool", () => {
  expect(stationProgress(station("a", "b"), path(["a", "b"], "c"))).toMatchObject({ done: true, cue: null, slug: "a" });
  expect(stationProgress(station("a"), path(["a"], null))).toMatchObject({ done: true, cue: null });
});

it("never marks a station without tools as done", () => {
  expect(stationProgress(station(), path(["a"], null))).toEqual({
    label: null,
    spoken: null,
    done: false,
    cue: null,
    slug: null,
  });
});

it("cues exactly one station at every point along the real path", () => {
  for (let count = 0; count <= labPathSlugs.length; count++) {
    const completed = new Set(labPathSlugs.slice(0, count));
    const progress = { completed, next: nextIncompleteLab(labPathSlugs, completed), started: count > 0 };
    const cues = labPath.filter((item) => stationProgress(item, progress).cue);
    expect(cues).toHaveLength(count === labPathSlugs.length ? 0 : 1);
  }
});
