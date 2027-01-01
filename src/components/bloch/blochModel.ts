// Everything the Bloch view draws, without three.js: the 3D scene and a 2D
// projection (L12) read the same data.
import { useLayoutEffect, useRef } from "react";
import {
  anglesToVector,
  blochDistance,
  gateAxisAngle,
  rotateBlochVector,
  type BlochVector,
} from "../../lib/quantum/bloch.ts";
import { formatAngleDegrees, radToDeg } from "../../lib/quantum/format.ts";
import type { BlochAngles, GateName } from "../../lib/quantum/types.ts";
import type { StageClock } from "../lab/stage/stageClock.ts";

export interface NamedState extends BlochAngles {
  label: string;
}

export const NAMED_STATES: readonly NamedState[] = [
  { label: "|0⟩", theta: 0, phi: 0 },
  { label: "|1⟩", theta: Math.PI, phi: 0 },
  { label: "|+⟩", theta: Math.PI / 2, phi: 0 },
  { label: "|−⟩", theta: Math.PI / 2, phi: Math.PI },
  { label: "|+i⟩", theta: Math.PI / 2, phi: Math.PI / 2 },
  { label: "|−i⟩", theta: Math.PI / 2, phi: (3 * Math.PI) / 2 },
];

/** Labelled ends of the axes. Mission targets are all among them. */
export const AXES: { name?: string; ket: string; end: BlochVector }[] = [
  { ket: "|0⟩", end: [0, 0, 1] },
  { ket: "|1⟩", end: [0, 0, -1] },
  { name: "X", ket: "|+⟩", end: [1, 0, 0] },
  { name: "Y", ket: "|+i⟩", end: [0, 1, 0] },
];

const namedState = (label: string) => NAMED_STATES.find((state) => state.label === label)!;

/** One state that satisfies each BLOCH_NARRATIVE step; the steps accept others too. */
const STEP_TARGETS: Record<string, NamedState> = {
  basis: namedState("|0⟩"),
  balanced: namedState("|+⟩"),
  phase: namedState("|+i⟩"),
  "target-one": namedState("|1⟩"),
};

export const targetForStep = (step: string | null): NamedState | null => (step && STEP_TARGETS[step]) || null;

/** Within this angle the state counts as being on the target, or as a named state. */
const SAME_STATE = 0.01;

export const isSameState = (a: BlochAngles, b: BlochAngles) =>
  blochDistance(anglesToVector(a), anglesToVector(b)) < SAME_STATE;

export const findNamedState = (angles: BlochAngles) => NAMED_STATES.find((state) => isSameState(state, angles)) ?? null;

/** One applied gate: a rotation of the Bloch vector, starting at `from`. */
export interface GateTurn {
  id: number;
  gate: GateName;
  from: BlochVector;
  axis: BlochVector;
  angle: number;
  /** False when nothing moves: the state lies on the axis, or the angle is 0. */
  moves: boolean;
}

export function makeTurn(id: number, gate: GateName, from: BlochAngles, param: number): GateTurn {
  const start = anglesToVector(from);
  const { axis, angle } = gateAxisAngle(gate, param);
  const offAxis = Math.sin(blochDistance(start, axis));
  return { id, gate, from: start, axis, angle, moves: angle > 1e-6 && offAxis > 1e-6 };
}

const AXIS_NAMES: Record<GateName, string> = { X: "X", Y: "Y", Z: "Z", H: "X+Z", Rx: "X", Ry: "Y", Rz: "Z" };

export const turnLabel = ({ gate, angle }: GateTurn) =>
  gate.startsWith("R") ? `${gate}(${formatAngleDegrees(angle)})` : gate;

export const turnMotion = ({ gate, angle }: GateTurn) =>
  `${Number(radToDeg(angle).toFixed(1))}° about ${AXIS_NAMES[gate]}`;

export const turnStaysPut = ({ angle, moves }: GateTurn) => !moves && angle > 1e-6;

export interface BlochViewProps {
  /** State after every applied gate. */
  state: BlochAngles;
  /** Gates since the state was last prepared, oldest first. */
  turns: readonly GateTurn[];
  target: NamedState | null;
  /** Plays the newest turn; see `useTurnPlayback`. */
  clock: StageClock;
}

export const TURN_MS = 700;

/** Plays each new turn once. Under reduced motion the clock goes straight to the end. */
export function useTurnPlayback(clock: StageClock, turns: readonly GateTurn[]) {
  const newest = turns[turns.length - 1]?.id ?? null;
  const shown = useRef(newest);
  useLayoutEffect(() => {
    if (shown.current === newest) return;
    shown.current = newest;
    clock.reset();
    if (newest !== null) clock.play();
  }, [clock, newest]);
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** How much of the newest turn is done, 0..1. */
export function turnProgress(clock: StageClock): number {
  const { status, progress } = clock.getSnapshot();
  return status === "playing" || status === "paused" ? ease(progress) : 1;
}

/** Where the arrow points right now. */
export function currentVector({ state, turns, clock }: Omit<BlochViewProps, "target">): BlochVector {
  const last = turns[turns.length - 1];
  const progress = turnProgress(clock);
  return last && progress < 1 ? rotateBlochVector(last.from, last.axis, last.angle * progress) : anglesToVector(state);
}

/** Older turns are still listed on the page, but only this many are drawn. */
const MAX_TRAIL = 12;

export interface TrailSegment {
  id: number;
  points: BlochVector[];
  /** 0..1 at each point, brightest at the newest end, so the direction shows without motion. */
  strength: number[];
}

const strengthAt = (age: number) => Math.max(0.25, 0.6 ** age);

/** The path the gates swept, one segment per gate that moved the state. */
export function trailSegments(turns: readonly GateTurn[]): TrailSegment[] {
  const moving = turns.filter((turn) => turn.moves).slice(-MAX_TRAIL);
  return moving.map(({ id, from, axis, angle }, index) => {
    const age = moving.length - 1 - index;
    const steps = Math.max(2, Math.ceil(angle / (Math.PI / 60)));
    const at = Array.from({ length: steps + 1 }, (_, i) => i / steps);
    return {
      id,
      points: at.map((t) => rotateBlochVector(from, axis, angle * t)),
      strength: at.map((t) => strengthAt(age + 1) + (strengthAt(age) - strengthAt(age + 1)) * t),
    };
  });
}

/** Where both views look from: +X points at the viewer and a little left, +Y to the right, |0⟩ up. */
export const HOME_VIEW: BlochVector = [3.1, 2.05, 1.6];

export interface ProjectedPoint {
  /** Right and up on the screen, in sphere radii. */
  x: number;
  y: number;
  /** Towards the viewer; negative is the far side of the sphere. */
  depth: number;
}

const unit = (v: BlochVector, length = Math.hypot(...v)): BlochVector => [v[0] / length, v[1] / length, v[2] / length];
const dot = (a: BlochVector, b: BlochVector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const TOWARDS = unit(HOME_VIEW);
const RIGHT = unit([-TOWARDS[1], TOWARDS[0], 0]);
const UPWARDS: BlochVector = [
  -TOWARDS[2] * RIGHT[1],
  TOWARDS[2] * RIGHT[0],
  TOWARDS[0] * RIGHT[1] - TOWARDS[1] * RIGHT[0],
];

/** Orthographic projection along `HOME_VIEW`. */
export const projectPoint = (v: BlochVector): ProjectedPoint => ({
  x: dot(v, RIGHT),
  y: dot(v, UPWARDS),
  depth: dot(v, TOWARDS),
});
