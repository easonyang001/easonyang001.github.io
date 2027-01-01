import * as C from "./complex.ts";
import type { Complex, Qubit1State, BlochAngles, GateName } from "./types.ts";

const EPS = 1e-9;
const SQRT1_2 = Math.SQRT1_2;

/** |psi> = cos(theta/2)|0> + e^(i*phi) sin(theta/2)|1> */
export function anglesToState({ theta, phi }: BlochAngles): Qubit1State {
  const alpha: Complex = { re: Math.cos(theta / 2), im: 0 };
  const beta: Complex = C.scale(C.expI(phi), Math.sin(theta / 2));
  return { alpha, beta };
}

/** Rotates the global phase so alpha is real and non-negative. */
export function normalizeGlobalPhase(state: Qubit1State): Qubit1State {
  const alphaMag = C.magnitude(state.alpha);
  const refPhase = alphaMag > EPS ? C.phase(state.alpha) : C.phase(state.beta);
  const correction = C.expI(-refPhase);
  return {
    alpha: C.mul(state.alpha, correction),
    beta: C.mul(state.beta, correction),
  };
}

export function stateToAngles(state: Qubit1State): BlochAngles {
  const normalized = normalizeGlobalPhase(state);
  const alphaMag = Math.min(1, Math.max(0, C.magnitude(normalized.alpha)));
  const theta = 2 * Math.acos(alphaMag);

  let phi = 0;
  if (Math.sin(theta / 2) > EPS) {
    phi = C.phase(normalized.beta);
    if (phi < 0) phi += 2 * Math.PI;
  }
  return { theta, phi };
}

export function probabilityFromState(state: Qubit1State): { p0: number; p1: number } {
  return { p0: C.magnitudeSquared(state.alpha), p1: C.magnitudeSquared(state.beta) };
}

function gateMatrix(gate: GateName, param: number): [[Complex, Complex], [Complex, Complex]] {
  switch (gate) {
    case "X":
      return [
        [C.ZERO, C.ONE],
        [C.ONE, C.ZERO],
      ];
    case "Y":
      return [
        [C.ZERO, { re: 0, im: -1 }],
        [{ re: 0, im: 1 }, C.ZERO],
      ];
    case "Z":
      return [
        [C.ONE, C.ZERO],
        [C.ZERO, { re: -1, im: 0 }],
      ];
    case "H":
      return [
        [{ re: SQRT1_2, im: 0 }, { re: SQRT1_2, im: 0 }],
        [{ re: SQRT1_2, im: 0 }, { re: -SQRT1_2, im: 0 }],
      ];
    case "Rx": {
      const c: Complex = { re: Math.cos(param / 2), im: 0 };
      const s: Complex = { re: 0, im: -Math.sin(param / 2) };
      return [
        [c, s],
        [s, c],
      ];
    }
    case "Ry": {
      const c: Complex = { re: Math.cos(param / 2), im: 0 };
      const s = Math.sin(param / 2);
      return [
        [c, { re: -s, im: 0 }],
        [{ re: s, im: 0 }, c],
      ];
    }
    case "Rz":
      return [
        [C.expI(-param / 2), C.ZERO],
        [C.ZERO, C.expI(param / 2)],
      ];
  }
}

export function applySingleQubitGate(state: Qubit1State, gate: GateName, param = 0): Qubit1State {
  const m = gateMatrix(gate, param);
  const alpha = C.add(C.mul(m[0][0], state.alpha), C.mul(m[0][1], state.beta));
  const beta = C.add(C.mul(m[1][0], state.alpha), C.mul(m[1][1], state.beta));
  return { alpha, beta };
}

/**
 * The physical Bloch-sphere axis (x, y, z) and angle a gate rotates around, using the
 * convention that U = e^(-i*angle*(n.sigma)/2) rotates the Bloch vector by `angle` about
 * unit axis `n` via the right-hand rule. X/Y/Z/H are all pi rotations about their named
 * (or, for H, diagonal) axis; Rx/Ry/Rz sweep the requested `param` angle about that axis.
 */
export function gateAxisAngle(gate: GateName, param: number): { axis: [number, number, number]; angle: number } {
  switch (gate) {
    case "X":
      return { axis: [1, 0, 0], angle: Math.PI };
    case "Y":
      return { axis: [0, 1, 0], angle: Math.PI };
    case "Z":
      return { axis: [0, 0, 1], angle: Math.PI };
    case "H":
      return { axis: [SQRT1_2, 0, SQRT1_2], angle: Math.PI };
    case "Rx":
      return { axis: [1, 0, 0], angle: param };
    case "Ry":
      return { axis: [0, 1, 0], angle: param };
    case "Rz":
      return { axis: [0, 0, 1], angle: param };
  }
}

/** A point on (or direction in) the Bloch sphere, in physical (x, y, z). */
export type BlochVector = readonly [number, number, number];

export function anglesToVector({ theta, phi }: BlochAngles): BlochVector {
  return [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
}

/** Right-handed rotation of `v` by `angle` about the unit `axis` (Rodrigues' formula). */
export function rotateBlochVector(v: BlochVector, axis: BlochVector, angle: number): BlochVector {
  const [x, y, z] = v;
  const [nx, ny, nz] = axis;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const along = (nx * x + ny * y + nz * z) * (1 - cos);
  return [
    x * cos + (ny * z - nz * y) * sin + nx * along,
    y * cos + (nz * x - nx * z) * sin + ny * along,
    z * cos + (nx * y - ny * x) * sin + nz * along,
  ];
}

/** Angle between two unit Bloch vectors, 0..pi. Accurate at both ends, unlike acos of the dot product. */
export function blochDistance(a: BlochVector, b: BlochVector): number {
  const gap = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const sum = Math.hypot(a[0] + b[0], a[1] + b[1], a[2] + b[2]);
  return 2 * Math.atan2(gap, sum);
}
