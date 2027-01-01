import { memo, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { anglesToVector, type BlochVector } from "../../lib/quantum/bloch.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import {
  AXES,
  currentVector,
  isSameState,
  projectPoint,
  trailSegments,
  turnProgress,
  useTurnPlayback,
  type BlochViewProps,
  type ProjectedPoint,
  type TrailSegment,
} from "./blochModel.ts";

// Everything inside the scaled group is in sphere radii with y up; strokes stay in pixels.
const stroke = { fill: "none", vectorEffect: "non-scaling-stroke" } as const;
const scaled = (v: BlochVector, k: number): BlochVector => [v[0] * k, v[1] * k, v[2] * k];
const pathOf = (points: ProjectedPoint[]) =>
  `M${points.map(({ x, y }) => `${x.toFixed(4)} ${y.toFixed(4)}`).join("L")}`;

interface Run {
  from: number;
  to: number;
  far: boolean;
}

/** Cuts a path where it passes behind the sphere, and at least every `longest` steps. */
function cutRuns(points: ProjectedPoint[], longest = Infinity): Run[] {
  const runs: Run[] = [];
  for (let i = 1; i < points.length; i++) {
    const far = points[i - 1].depth + points[i].depth < 0;
    const last = runs[runs.length - 1];
    if (last && last.far === far && last.to - last.from < longest) last.to = i;
    else runs.push({ from: i - 1, to: i, far });
  }
  return runs;
}

const circle = (point: (a: number) => BlochVector) => {
  const points = Array.from({ length: 129 }, (_, i) => projectPoint(point((i / 128) * Math.PI * 2)));
  return cutRuns(points).map(({ from, to, far }) => ({ d: pathOf(points.slice(from, to + 1)), far }));
};
const GREAT_CIRCLES = [
  ...circle((a) => [Math.cos(a), Math.sin(a), 0]),
  ...circle((a) => [Math.cos(a), 0, Math.sin(a)]),
  ...circle((a) => [0, Math.cos(a), Math.sin(a)]),
];

const Sphere = memo(function Sphere() {
  return (
    <>
      <circle r={1} className="fill-surface-raised" />
      <circle r={1} {...stroke} stroke={labPalette.rejected} strokeOpacity={0.6} />
      {GREAT_CIRCLES.map(({ d, far }) => (
        <path key={d} d={d} {...stroke} stroke={labPalette.rejected} strokeOpacity={far ? 0.2 : 0.45} />
      ))}
      {AXES.slice(1).map(({ ket, end }) => (
        <path
          key={ket}
          d={pathOf([projectPoint(scaled(end, -1.15)), projectPoint(scaled(end, 1.15))])}
          {...stroke}
          stroke={labPalette.rejected}
          strokeOpacity={0.45}
        />
      ))}
    </>
  );
});

const RUN_STEPS = 5;

/** One swept path, drawn up to `progress`. The far side is fainter. */
const Trail = memo(function Trail({ segment, progress }: { segment: TrailSegment; progress: number }) {
  const points = useMemo(() => segment.points.map(projectPoint), [segment]);
  const drawn = points.slice(0, Math.floor((points.length - 1) * progress) + 1);
  return (
    <>
      {cutRuns(drawn, RUN_STEPS).map(({ from, to, far }) => (
        <path
          key={from}
          d={pathOf(drawn.slice(from, to + 1))}
          {...stroke}
          stroke={labPalette.categoryA}
          strokeWidth={3.5}
          strokeOpacity={segment.strength[to] * (far ? 0.6 : 1)}
        />
      ))}
      <circle cx={points[0].x} cy={points[0].y} r={0.026} fill={labPalette.rejected} />
    </>
  );
});

/** A disc of `radius` facing along `direction`, as the ellipse the viewer sees. */
function discAt(direction: BlochVector, distance: number, radius: number) {
  const { x, y, depth } = projectPoint(direction);
  const turn = (Math.atan2(y, x) * 180) / Math.PI;
  return {
    rx: radius * Math.abs(depth),
    ry: radius,
    transform: `translate(${x * distance} ${y * distance}) rotate(${turn})`,
  };
}

function StateArrow({ vector }: { vector: BlochVector }) {
  const tip = projectPoint(vector);
  const length = Math.hypot(tip.x, tip.y);
  // Across the arrow on screen; an arrow seen end-on shows only its base disc.
  const across = length > 1e-6 ? { x: (-tip.y / length) * 0.05, y: (tip.x / length) * 0.05 } : { x: 0, y: 0 };
  const base = { x: tip.x * 0.86, y: tip.y * 0.86 };
  return (
    <g data-bloch-state="" opacity={tip.depth < 0 ? 0.7 : 1}>
      <path d={pathOf([projectPoint([0, 0, 0]), projectPoint(scaled(vector, 0.9))])} {...stroke} stroke={labPalette.categoryA} strokeWidth={3} />
      <ellipse {...discAt(vector, 0.86, 0.05)} fill={labPalette.categoryA} />
      <path
        d={`M${tip.x} ${tip.y}L${base.x + across.x} ${base.y + across.y}L${base.x - across.x} ${base.y - across.y}Z`}
        fill={labPalette.categoryA}
      />
    </g>
  );
}

const LABEL_HALF_WIDTH = 44;
const RING_RADIUS = 0.1;

function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

/** The Bloch view without WebGL: a fixed orthographic projection of the same data. */
export default function BlochProjection({ state, turns, target, clock }: BlochViewProps) {
  const { ref, width, height } = useSize();
  useTurnPlayback(clock, turns);
  useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getSnapshot);

  const segments = useMemo(() => trailSegments(turns), [turns]);
  const newest = turns[turns.length - 1];
  const progress = turnProgress(clock);
  const vector = currentVector({ state, turns, clock });
  const targetVector = target && anglesToVector(target);
  // Same size as the 3D view, unless the side labels need the room.
  const radius = Math.max(0, Math.min(height * 0.35, (width / 2 - LABEL_HALF_WIDTH) / 1.1));

  return (
    <div ref={ref} aria-hidden="true" data-bloch-projection="" className="relative h-full w-full">
      {radius > 0 && (
        <svg width={width} height={height} className="absolute inset-0">
          <g transform={`translate(${width / 2} ${height / 2}) scale(${radius} ${-radius})`}>
            <Sphere />
            {segments.map((segment) => (
              <Trail key={segment.id} segment={segment} progress={segment.id === newest?.id ? progress : 1} />
            ))}
            {newest && (
              <path
                d={pathOf([projectPoint(scaled(newest.axis, -1.2)), projectPoint(scaled(newest.axis, 1.2))])}
                {...stroke}
                stroke={labPalette.categoryB}
                strokeWidth={1.5}
                strokeDasharray="6 6"
              />
            )}
            {targetVector && (
              <g data-bloch-target="" stroke={labPalette.target}>
                <path
                  d={pathOf([projectPoint([0, 0, 0]), projectPoint(targetVector)])}
                  {...stroke}
                  strokeWidth={2}
                  strokeOpacity={0.5}
                  strokeDasharray="7 6"
                />
                <ellipse
                  {...discAt(targetVector, 1.01, RING_RADIUS)}
                  {...stroke}
                  strokeWidth={2.5}
                  strokeOpacity={target && isSameState(state, target) ? 1 : 0.7}
                />
              </g>
            )}
            <StateArrow vector={vector} />
          </g>
          {AXES.map(({ name, ket, end }) => {
            const { x, y } = projectPoint(scaled(end, 1.32));
            const isTarget = target?.label === ket;
            const labelY = height / 2 - y * radius;
            // On small stages the longer target label would run into the ring.
            const ringBottom = height / 2 - (projectPoint(end).y - RING_RADIUS) * radius;
            return (
              <text
                key={ket}
                x={width / 2 + x * radius}
                y={isTarget && name ? Math.max(labelY, ringBottom + 12) : labelY}
                textAnchor="middle"
                dominantBaseline="central"
                className={`font-mono text-[12px] ${isTarget ? "fill-text-primary" : "fill-text-secondary"}`}
              >
                {isTarget ? `Target ${ket}` : name ? `${name} ${ket}` : ket}
              </text>
            );
          })}
        </svg>
      )}
      {/* A flat drawing cannot show this on its own. */}
      {projectPoint(vector).depth < -0.05 && (
        <p className="absolute bottom-4 left-4 max-w-[38%] text-small text-text-secondary md:bottom-6 md:left-6">
          Arrow points away from you.
        </p>
      )}
    </div>
  );
}
