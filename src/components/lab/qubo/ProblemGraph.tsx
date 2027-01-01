import type { Bitstring, QuboMatrix } from "../../../lib/optimization/qubo.ts";
import { labPalette } from "../../../lib/viz/labPalette.ts";
import { formatSigned, sameLink, type Link } from "./types.ts";

interface ProblemGraphProps {
  variables: string[];
  matrix: QuboMatrix;
  bits: Bitstring;
  width: number;
  height: number;
  link: Link | null;
  onLink: (link: Link | null) => void;
  onFlip: (index: number) => void;
}

// Selected nodes and cells use #2A2350: accent at 25% over the panel, opaque so
// the edges do not show through.
const NODE = 52;
const MARGIN = NODE / 2 + 4;

/** Corners of a rectangle, or a triangle: no edge label lands on the crossing. */
const LAYOUTS: Record<number, [number, number][]> = {
  3: [[0.5, 0], [1, 1], [0, 1]],
  4: [[0, 0], [1, 0], [1, 1], [0, 1]],
};

function nodePositions(count: number, width: number, height: number) {
  const spanY = height - 2 * MARGIN;
  const spanX = Math.min(width - 2 * MARGIN, spanY * 2);
  const left = (width - spanX) / 2;
  return LAYOUTS[count].map(([x, y]) => ({ x: left + x * spanX, y: MARGIN + y * spanY }));
}

/** One node per variable, one edge per non-zero pair coefficient. Click a node to flip its bit. */
export default function ProblemGraph({
  variables,
  matrix,
  bits,
  width,
  height,
  link,
  onLink,
  onFlip,
}: ProblemGraphProps) {
  const nodes = nodePositions(variables.length, width, height);
  const edges = matrix.flatMap((row, i) =>
    row.flatMap((value, j) => (j > i && value !== 0 ? [{ i, j, value }] : [])),
  );
  const largest = Math.max(...edges.map((edge) => Math.abs(edge.value)), 1);

  return (
    <div role="group" aria-label="Problem graph" className="relative" style={{ width, height }}>
      <svg width={width} height={height} aria-hidden="true" className="absolute inset-0">
        {edges.map(({ i, j, value }) => {
          const a = nodes[i];
          const b = nodes[j];
          const diagonal = variables.length === 4 && j - i === 2;
          const at = diagonal ? 0.34 : 0.5;
          const active = bits[i] === 1 && bits[j] === 1;
          const linked = sameLink(link, i, j);
          const line = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
          const color = linked ? labPalette.target : active ? labPalette.categoryA : labPalette.rejected;
          return (
            <g key={`${i}-${j}`} onPointerEnter={() => onLink({ row: i, col: j })} onPointerLeave={() => onLink(null)}>
              <line {...line} stroke="transparent" strokeWidth={22} />
              <line
                {...line}
                stroke={color}
                strokeWidth={1 + 5 * (Math.abs(value) / largest)}
                strokeOpacity={linked || active ? 1 : 0.6}
              />
              <text
                x={a.x + (b.x - a.x) * at}
                y={a.y + (b.y - a.y) * at}
                dy="0.35em"
                textAnchor="middle"
                className="font-mono tabular-nums text-[12px]"
                fill={linked || active ? labPalette.target : labPalette.rejected}
                stroke="#0B1220"
                strokeWidth={6}
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                {formatSigned(value)}
              </text>
            </g>
          );
        })}
      </svg>
      {variables.map((name, i) => {
        const on = bits[i] === 1;
        const linked = link !== null && (link.row === i || link.col === i);
        return (
          <button
            key={name}
            type="button"
            aria-label={name}
            aria-pressed={on}
            onClick={() => onFlip(i)}
            onPointerEnter={() => onLink({ row: i, col: i })}
            onPointerLeave={() => onLink(null)}
            onFocus={() => onLink({ row: i, col: i })}
            onBlur={() => onLink(null)}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 leading-none transition-colors duration-150 ${
              on ? "bg-[#2A2350] text-text-primary" : "bg-panel-bg text-text-secondary"
            } ${linked ? "border-text-primary" : on ? "border-accent-hover" : "border-text-muted"}`}
            style={{ left: nodes[i].x, top: nodes[i].y, width: NODE, height: NODE }}
          >
            <span className="text-[11px]">{name}</span>
            <span className="mt-1 font-mono tabular-nums text-body leading-none">{bits[i]}</span>
          </button>
        );
      })}
    </div>
  );
}
