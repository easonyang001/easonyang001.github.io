// Geometry and settle dynamics for the abstract /lab lobby. Pure maths, no
// three.js. This is a concept picture, not a simulation of a device.

export type Vec3 = [number, number, number];

/** Seconds since load, and seconds of idle motion (held while a node is active). */
export interface Clock {
  settle: number;
  drift: number;
}

export interface LatticeNode {
  /** Resting place in the settled lattice. */
  rest: Vec3;
  /** Displacement from `rest` before the settle starts. */
  scatter: Vec3;
  /** Ising spin after annealing, +1 or -1. */
  spin: 1 | -1;
}

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HEX_SIDE = 1.72;
export const LOWER_Y = 1.15;
const UPPER_Y = 2.85;

/** Where each station should sit; it snaps to the nearest lattice node. */
const STATION_TARGETS: [number, number][] = [
  [-6.0, 1.4],
  [-3.0, -0.9],
  [-0.2, 2.4],
  [3.2, 0.2],
  [6.0, 1.6],
];

/** Heavy-hex coupling graph: a qubit on every vertex and edge of a honeycomb. */
function heavyHex(y: number, inside: (x: number, z: number) => boolean) {
  const vertices: Vec3[] = [];
  const w = Math.sqrt(3) * HEX_SIDE;
  for (let row = -6; row <= 6; row++) {
    for (let col = -8; col <= 8; col++) {
      const x = (col + (row & 1 ? 0.5 : 0)) * w;
      const z = row * 1.5 * HEX_SIDE;
      for (const dz of [-HEX_SIDE / 2, HEX_SIDE / 2]) {
        if (inside(x, z + dz)) vertices.push([x, y, z + dz]);
      }
    }
  }
  const nodes = [...vertices];
  const edges: [number, number][] = [];
  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      const a = vertices[i];
      const b = vertices[j];
      if (Math.abs(Math.hypot(a[0] - b[0], a[2] - b[2]) - HEX_SIDE) > 0.01) continue;
      const mid = nodes.push([(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2]) - 1;
      edges.push([i, mid], [mid, j]);
    }
  }
  return { nodes, edges };
}

/** Simulated annealing of an antiferromagnet on the graph, run once up front. */
function annealSpins(count: number, edges: [number, number][], random: () => number) {
  const spins = Array.from({ length: count }, () => (random() < 0.5 ? 1 : -1) as 1 | -1);
  const neighbours: number[][] = Array.from({ length: count }, () => []);
  for (const [a, b] of edges) {
    neighbours[a].push(b);
    neighbours[b].push(a);
  }
  const sweeps = 120;
  for (let sweep = 0; sweep < sweeps; sweep++) {
    const temperature = 2.5 * (1 - sweep / sweeps) + 0.01;
    for (let i = 0; i < count; i++) {
      const field = neighbours[i].reduce((sum, j) => sum + spins[j], 0);
      const cost = -2 * spins[i] * field; // E = +sum s_i s_j
      if (cost <= 0 || random() < Math.exp(-cost / temperature)) spins[i] = spins[i] === 1 ? -1 : 1;
    }
  }
  return spins;
}

function buildLattice() {
  const random = seededRandom(11);
  // The lower sheet stops short behind the upper one, where the two would
  // overlap on screen into a tangle of couplers.
  const lower = heavyHex(LOWER_Y, (x, z) => (x / 8.4) ** 2 + (z / 4.9) ** 2 <= 1 && !(x > -1.6 && z < -3.2));
  const upper = heavyHex(UPPER_Y, (x, z) => ((x - 1.6) / 4.7) ** 2 + ((z + 1.6) / 2.9) ** 2 <= 1);
  const positions = [...lower.nodes, ...upper.nodes];
  const edges = [
    ...lower.edges,
    ...upper.edges.map(([a, b]): [number, number] => [a + lower.nodes.length, b + lower.nodes.length]),
  ];
  // Sparse vertical couplers between the two sheets.
  upper.nodes.forEach((node, i) => {
    if (i % 3 !== 0) return;
    const below = lower.nodes.findIndex((n) => Math.hypot(n[0] - node[0], n[2] - node[2]) < 0.01);
    if (below >= 0) edges.push([below, i + lower.nodes.length]);
  });
  const spins = annealSpins(positions.length, edges, random);
  const nodes: LatticeNode[] = positions.map((rest, i) => ({
    rest,
    scatter: [(random() - 0.5) * 5, (random() - 0.35) * 5, (random() - 0.5) * 5],
    spin: spins[i],
  }));
  const stationNodes = STATION_TARGETS.map(([x, z]) => {
    let best = 0;
    for (let i = 1; i < lower.nodes.length; i++) {
      const d = (k: number) => Math.hypot(lower.nodes[k][0] - x, lower.nodes[k][2] - z);
      if (d(i) < d(best)) best = i;
    }
    return best;
  });
  return { nodes, edges, stationNodes };
}

export const lattice = buildLattice();

/** 1 at t = 0, about 0.02 at 1.5 s: a critically damped relaxation. */
export function unsettled(t: number): number {
  return Math.exp(-4 * t) * (1 + 4 * t);
}

/** Position of a node: settle on load, then a slow breath through the sheet. */
export function nodePosition(index: number, settleTime: number, driftTime: number, out: Float32Array, at: number) {
  const { rest, scatter } = lattice.nodes[index];
  const k = unsettled(settleTime);
  const breath = 0.07 * Math.sin(0.45 * driftTime + rest[0] * 0.42 + rest[2] * 0.3);
  out[at] = rest[0] + scatter[0] * k;
  out[at + 1] = rest[1] + scatter[1] * k + breath * (1 - k);
  out[at + 2] = rest[2] + scatter[2] * k;
}

// Each station sits above a valley, so "station" and "low energy" coincide.
const WELLS: { x: number; z: number; depth: number; width: number }[] = [
  ...lattice.stationNodes.map((index, i) => ({
    x: lattice.nodes[index].rest[0],
    z: lattice.nodes[index].rest[2],
    depth: [1.25, 1.35, 1.3, 1.5, 1.35][i],
    width: [1.15, 1.3, 1.15, 1.35, 1.2][i],
  })),
  { x: -10.5, z: -3.5, depth: 1.1, width: 1.7 },
  { x: 0.4, z: -5.6, depth: 1.2, width: 1.7 },
  { x: 8.4, z: -4.6, depth: 1.3, width: 1.8 },
  { x: 11.5, z: 2.6, depth: 1.0, width: 1.7 },
];

/** Landscape height: gentle ridges minus the wells. */
export function energy(x: number, z: number): number {
  const ridges = 0.34 * Math.sin(0.55 * x + 0.8) * Math.cos(0.62 * z - 0.4) + 0.2 * Math.sin(0.9 * x - 0.7 * z);
  return WELLS.reduce(
    (h, w) => h - w.depth * Math.exp(-((x - w.x) ** 2 + (z - w.z) ** 2) / (2 * w.width ** 2)),
    0.35 + ridges,
  );
}
