import { useRef } from "react";
import { magnitudeSquared, phase } from "../../lib/quantum/complex.ts";
import { radToDeg } from "../../lib/quantum/format.ts";
import type { Complex } from "../../lib/quantum/types.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";

interface PhaseDiscsProps {
  basisLabels: string[];
  statevector: Complex[];
}

const R = 28;
const BOX = R + 2;
/** Below this the phase is rounding noise, not physics. */
const NEGLIGIBLE = 1e-6;
const MOTION = "motion-safe:transition-transform motion-safe:duration-150";

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

function formatPercent(p: number) {
  if (p < NEGLIGIBLE) return "0%";
  return p < 0.0005 ? "<0.1%" : `${oneDecimal(p * 100)}%`;
}

/** Counterclockwise from the positive real axis, in [0, 360). */
const phaseDegrees = (amplitude: Complex) => oneDecimal(radToDeg(phase(amplitude)) + 360) % 360;

function PhaseDisc({ label, amplitude }: { label: string; amplitude: Complex }) {
  const p = magnitudeSquared(amplitude);
  const present = p >= NEGLIGIBLE;
  const degrees = phaseDegrees(amplitude);
  // Unwrapped, so 350° → 10° turns 20° instead of almost a full circle.
  const turn = useRef(degrees);
  if (present) turn.current += ((((degrees - turn.current + 180) % 360) + 360) % 360) - 180;

  const percent = formatPercent(p);
  return (
    <div
      role="img"
      aria-label={present ? `|${label}⟩: ${percent}, phase ${degrees}°` : `|${label}⟩: ${percent}`}
      className="text-center font-mono text-small text-text-secondary"
    >
      <svg viewBox={`${-BOX} ${-BOX} ${BOX * 2} ${BOX * 2}`} className="mx-auto block w-full max-w-16">
        <circle r={R} fill="none" stroke={labPalette.rejected} strokeOpacity="0.6" />
        {/* Radius = |amplitude|, so the filled area is the probability. */}
        <circle
          r={R}
          fill={labPalette.categoryA}
          fillOpacity="0.35"
          stroke={present ? labPalette.categoryA : "none"}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          className={MOTION}
          style={{ transform: `scale(${Math.sqrt(p)})` }}
        />
        {present && (
          <line
            x2={R}
            stroke={labPalette.target}
            strokeWidth="2"
            className={MOTION}
            style={{ transform: `rotate(${-turn.current}deg)` }}
          />
        )}
      </svg>
      <p className="mt-2 text-text-primary">|{label}⟩</p>
      <p>{percent}</p>
      <p>{present ? `${degrees}°` : "–"}</p>
    </div>
  );
}

/** Circle notation: one disc per basis state. Sixteen states wrap to four per row on a phone. */
export default function PhaseDiscs({ basisLabels, statevector }: PhaseDiscsProps) {
  return (
    <ul
      data-lab-visual="phase-discs"
      aria-label="Probability and phase of each basis state"
      className="mb-8 grid max-w-prose grid-cols-4 gap-x-2 gap-y-6 md:grid-cols-8"
    >
      {basisLabels.map((label, i) => (
        <li key={label}>
          <PhaseDisc label={label} amplitude={statevector[i]} />
        </li>
      ))}
    </ul>
  );
}
