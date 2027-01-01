import { magnitudeSquared, phase } from "../../lib/quantum/complex.ts";
import { radToDeg } from "../../lib/quantum/format.ts";
import type { Complex } from "../../lib/quantum/types.ts";

/** Below this probability the phase is rounding noise, not physics. */
export const NEGLIGIBLE = 1e-6;

/**
 * Each amplitude's phase in degrees, counterclockwise in [0, 360), one decimal.
 * Unless `raw`, measured from the first amplitude that is not negligible, which
 * removes the unobservable global phase.
 */
export function phaseDegrees(statevector: Complex[], raw = false): number[] {
  const first = raw ? undefined : statevector.find((a) => magnitudeSquared(a) >= NEGLIGIBLE);
  const reference = first ? phase(first) : 0;
  return statevector.map(
    (a) => (Math.round(((radToDeg(phase(a) - reference) + 720) % 360) * 10) / 10) % 360,
  );
}
