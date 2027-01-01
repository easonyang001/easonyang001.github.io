import type { KeyboardEvent, PointerEvent } from "react";
import { formatBitstring, type EnergySpectrum, type QuboSolution } from "../../../lib/optimization/qubo.ts";
import { labPalette } from "../../../lib/viz/labPalette.ts";
import { formatEnergy } from "./types.ts";

interface EnergyLadderProps {
  ranked: QuboSolution[];
  spectrum: EnergySpectrum;
  /** Position of the current state in `ranked`. */
  current: number;
  /** A count rule is set, so some assignments may break it. */
  constrained: boolean;
  width: number;
  height: number;
  onSelect: (index: number) => void;
}

const AXIS = 48;
const KEY_HEIGHT = 20;

/** Every assignment as one step, ordered and placed by energy. One tab stop; arrow keys walk it. */
export default function EnergyLadder({
  ranked,
  spectrum,
  current,
  constrained,
  width,
  height,
  onSelect,
}: EnergyLadderProps) {
  const { levels, levelOf } = spectrum;
  const last = ranked.length - 1;
  const column = (width - AXIS) / ranked.length;
  const upright = column < 34;
  const labelHeight = upright ? 34 : 18;
  const top = 10;
  const bottom = height - KEY_HEIGHT - labelHeight - 8;
  const lowest = levels[0].energy;
  const highest = levels[levels.length - 1].energy;
  const yOf = (energy: number) =>
    highest === lowest ? (top + bottom) / 2 : bottom - ((energy - lowest) / (highest - lowest)) * (bottom - top);
  const xOf = (index: number) => AXIS + (index + 0.5) * column;
  const half = column / 2 - Math.min(3, column * 0.1);
  const state = ranked[current];
  const level = levelOf[current];

  const onKeyDown = (event: KeyboardEvent) => {
    const target = {
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    onSelect(Math.max(0, Math.min(last, target)));
  };

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left - AXIS;
    onSelect(Math.max(0, Math.min(last, Math.floor(x / column))));
  };

  return (
    <div data-lab-visual="energy-ranking" style={{ width, height }}>
      <ul
        className="flex gap-x-4 overflow-hidden whitespace-nowrap text-[12px] leading-4 text-text-secondary"
        style={{ height: KEY_HEIGHT }}
      >
        <li className="flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4.5" fill={labPalette.categoryA} /></svg>
          Current
        </li>
        <li className="flex items-center gap-1.5">
          <svg width="14" height="10" aria-hidden="true"><path d="M0 5h14" stroke={labPalette.target} strokeWidth="4" /></svg>
          Lowest
        </li>
        {constrained && (
          <li className="flex items-center gap-1.5">
            <svg width="14" height="10" aria-hidden="true"><path d="M0 5h14" stroke={labPalette.rejected} strokeWidth="2" strokeDasharray="3 2" /></svg>
            Breaks count rule
          </li>
        )}
      </ul>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Assignment by energy rank"
        aria-valuemin={1}
        aria-valuemax={ranked.length}
        aria-valuenow={current + 1}
        aria-valuetext={`${formatBitstring(state.bits)}, energy ${state.energy.toFixed(2)}, level ${level + 1} of ${levels.length}${state.feasible ? "" : ", breaks the count rule"}`}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pick(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event);
        }}
        className="cursor-pointer touch-pan-y select-none rounded-md outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        <svg width={width} height={height - KEY_HEIGHT} aria-hidden="true" className="block">
          <path d={`M${AXIS} ${yOf(lowest)}H${width}`} stroke={labPalette.rejected} strokeOpacity={0.35} strokeDasharray="2 4" />
          <g className="font-mono tabular-nums text-[11px]" textAnchor="end" fill={labPalette.rejected}>
            <text x={AXIS - 8} y={yOf(lowest)} dy="0.35em">{formatEnergy(lowest)}</text>
            {highest !== lowest && <text x={AXIS - 8} y={yOf(highest)} dy="0.35em">{formatEnergy(highest)}</text>}
          </g>
          {ranked.map((item, index) => {
            const x = xOf(index);
            const y = yOf(item.energy);
            const isLowest = levelOf[index] === 0;
            const isCurrent = index === current;
            const color = isCurrent ? labPalette.categoryA : isLowest ? labPalette.target : labPalette.rejected;
            const bits = formatBitstring(item.bits);
            return (
              <g key={bits}>
                <path
                  d={`M${x - half} ${y}H${x + half}`}
                  stroke={isLowest ? labPalette.target : labPalette.rejected}
                  strokeWidth={isLowest ? 4 : 2}
                  strokeDasharray={item.feasible ? undefined : "3 2"}
                />
                <text
                  className="font-mono tabular-nums text-[11px]"
                  fill={color}
                  textAnchor="middle"
                  dy="0.35em"
                  transform={`translate(${x} ${bottom + 10 + labelHeight / 2}) rotate(${upright ? -90 : 0})`}
                >
                  {bits}
                </text>
              </g>
            );
          })}
          {/* The jump along the ladder is the point, so the marker travels. */}
          <g
            className="transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{ transform: `translate(${xOf(current)}px, ${yOf(state.energy)}px)` }}
          >
            <circle r={6} fill={labPalette.categoryA} stroke="#0B1220" strokeWidth={2} />
          </g>
        </svg>
      </div>
    </div>
  );
}
