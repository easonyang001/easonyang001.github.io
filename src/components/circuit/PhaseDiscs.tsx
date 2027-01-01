import { useRef, useState } from "react";
import { magnitudeSquared } from "../../lib/quantum/complex.ts";
import type { Complex } from "../../lib/quantum/types.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import { NEGLIGIBLE, phaseDegrees } from "./phaseDegrees.ts";

interface PhaseDiscsProps {
  basisLabels: string[];
  statevector: Complex[];
}

const R = 28;
const BOX = R + 2;
const MOTION = "motion-safe:transition-transform motion-safe:duration-150";

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

function formatPercent(p: number) {
  if (p < NEGLIGIBLE) return "0%";
  return p < 0.0005 ? "<0.1%" : `${oneDecimal(p * 100)}%`;
}

interface PhaseDiscProps {
  label: string;
  amplitude: Complex;
  degrees: number;
  raw: boolean;
}

function PhaseDisc({ label, amplitude, degrees, raw }: PhaseDiscProps) {
  const p = magnitudeSquared(amplitude);
  const present = p >= NEGLIGIBLE;
  // Unwrapped, so 350° → 10° turns 20° instead of almost a full circle.
  const turn = useRef(degrees);
  if (present) turn.current += ((((degrees - turn.current + 180) % 360) + 360) % 360) - 180;

  const percent = formatPercent(p);
  return (
    <div
      role="img"
      aria-label={present ? `|${label}⟩: ${percent}, ${raw ? "raw" : "relative"} phase ${degrees}°` : `|${label}⟩: ${percent}`}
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
  const [raw, setRaw] = useState(false);
  const degrees = phaseDegrees(statevector, raw);
  return (
    <div className="mb-8 max-w-prose">
      <p className="text-small text-text-secondary">
        Global phase cannot be measured, so phases are shown relative to the first state present.
      </p>
      <label className="mt-2 inline-flex items-center gap-2 text-small text-text-secondary">
        <input type="checkbox" checked={raw} onChange={(e) => setRaw(e.target.checked)} className="accent-accent" />
        Show raw phase
      </label>
      <ul
        data-lab-visual="phase-discs"
        aria-label="Probability and phase of each basis state"
        className="mt-4 grid grid-cols-4 gap-x-2 gap-y-6 md:grid-cols-8"
      >
        {basisLabels.map((label, i) => (
          <li key={label}>
            <PhaseDisc label={label} amplitude={statevector[i]} degrees={degrees[i]} raw={raw} />
          </li>
        ))}
      </ul>
    </div>
  );
}
