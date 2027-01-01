import type { LabTool } from "../types/index.ts";
import { labTools } from "./labTools.ts";
import { projects } from "./projects.ts";

// Single source for the five-station learning path. The /lab path list, the
// 3D lobby panels and each tool's "next step" all read from here. The order is
// a suggestion, never a lock.

/** Ids of the stations that exist in the LAB01 3D scene. */
export type LabSceneStationId = "console" | "control" | "optical" | "qpu" | "readout";

export type LabStationId = "state" | "circuit" | "optimization" | "hybrid" | "research-case";

export interface LabPathTool {
  /** Matches a slug in labTools.ts and the /lab/<slug> route. */
  slug: string;
  role: "tool" | "challenge";
  /** Scene stations whose panel links to this tool. */
  sceneStations: LabSceneStationId[];
}

export interface LabResearchLink {
  label: string;
  href: string;
}

export interface LabStation {
  id: LabStationId;
  /** Two-digit label, "01" to "05". */
  number: string;
  title: string;
  question: string;
  /** Scene stations whose panel shows this learning station. */
  sceneStations: LabSceneStationId[];
  /** Model limitation to show next to the station. */
  note: string | null;
  tools: LabPathTool[];
  researchLinks: LabResearchLink[];
}

/** LAB01 is the lobby that hosts the path, so it is not a step on it. */
export const LAB_LOBBY_SLUG = "lab01-first-person";

// The title comes from the project entry, so a [SAMPLE] prefix stays visible
// and the link disappears if the entry is removed.
function projectLinks(...slugs: string[]): LabResearchLink[] {
  return slugs.flatMap((slug) => {
    const project = projects.find((item) => item.slug === slug);
    return project ? [{ label: project.title, href: `/projects/${slug}` }] : [];
  });
}

export const labPath: LabStation[] = [
  {
    id: "state",
    number: "01",
    title: "State",
    question: "What does the state of a single qubit look like?",
    sceneStations: ["optical"],
    note: null,
    tools: [{ slug: "bloch-sphere", role: "tool", sceneStations: ["optical"] }],
    researchLinks: [],
  },
  {
    id: "circuit",
    number: "02",
    title: "Circuit",
    question: "How do gates turn states into entanglement and measurement results?",
    sceneStations: ["control", "readout", "qpu"],
    note: null,
    tools: [
      { slug: "circuit", role: "tool", sceneStations: ["control", "readout"] },
      { slug: "system-recovery", role: "challenge", sceneStations: ["qpu"] },
    ],
    researchLinks: [],
  },
  {
    id: "optimization",
    number: "03",
    title: "Optimization",
    question: "How do you write a decision problem as energy, then find the lowest point?",
    sceneStations: ["console"],
    note: "Classical computation. It runs on this workstation, not on the ion trap.",
    tools: [
      { slug: "qubo", role: "tool", sceneStations: ["console"] },
      { slug: "annealing", role: "tool", sceneStations: ["console"] },
    ],
    researchLinks: projectLinks("aed-placement-optimization"),
  },
  {
    id: "hybrid",
    number: "04",
    title: "Hybrid",
    question: "How are parameterized circuits trained, and when does training stall?",
    sceneStations: ["console"],
    note: null,
    tools: [
      { slug: "vqe-h2", role: "tool", sceneStations: ["console"] },
      { slug: "vqc", role: "tool", sceneStations: ["console"] },
      { slug: "quantum-kernel", role: "tool", sceneStations: ["console"] },
      { slug: "barren-plateau", role: "tool", sceneStations: ["console"] },
    ],
    researchLinks: projectLinks("hybrid-quantum-solver"),
  },
  {
    // No tool yet: whether to build a simplified case is still an open decision.
    id: "research-case",
    number: "05",
    title: "Research case",
    question: "What do these ideas look like in a real problem?",
    sceneStations: ["console"],
    note: null,
    tools: [],
    researchLinks: [{ label: "Solutions", href: "/solutions" }],
  },
];

/** Every tool on the path, in suggested order. */
export const labPathSlugs: string[] = labPath.flatMap((station) => station.tools.map((tool) => tool.slug));

export function getLabStation(slug: string): LabStation | null {
  return labPath.find((station) => station.tools.some((tool) => tool.slug === slug)) ?? null;
}

function toolAt(index: number): LabTool | null {
  const slug = labPathSlugs[index];
  return labTools.find((tool) => tool.slug === slug) ?? null;
}

/** Neighbouring tools across station boundaries; null at either end or off the path. */
export function getLabNeighbors(slug: string): { previous: LabTool | null; next: LabTool | null } {
  const index = labPathSlugs.indexOf(slug);
  if (index === -1) return { previous: null, next: null };
  return { previous: toolAt(index - 1), next: toolAt(index + 1) };
}
