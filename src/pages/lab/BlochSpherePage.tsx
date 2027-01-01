import { useLayoutEffect, useMemo, useState } from "react";
import LabNarrative, { BLOCH_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import BlochStage from "../../components/bloch/BlochStage.tsx";
import ControlPanel from "../../components/bloch/ControlPanel.tsx";
import {
  TURN_MS,
  findNamedState,
  makeTurn,
  targetForStep,
  turnLabel,
  turnMotion,
  type GateTurn,
} from "../../components/bloch/blochModel.ts";
import LabShell from "../../components/lab/LabShell.tsx";
import { Readout } from "../../components/lab/controls/Readout.tsx";
import { useStageClockController } from "../../components/lab/stage/useStageClock.ts";
import { LAB_PROGRESS_EVENT } from "../../lib/lab/progress.ts";
import {
  anglesToState,
  anglesToVector,
  applySingleQubitGate,
  blochDistance,
  probabilityFromState,
  stateToAngles,
} from "../../lib/quantum/bloch.ts";
import { degToRad, formatAngleDegrees, formatComplex, formatKet } from "../../lib/quantum/format.ts";
import type { BlochAngles, GateName } from "../../lib/quantum/types.ts";

const SLUG = "bloch-sphere";
const START: BlochAngles = { theta: 0, phi: 0 };

// The shell's next step follows labPath, so the narrative's own link is dropped.
const NARRATIVE: NarrativeConfig = {
  ...BLOCH_NARRATIVE,
  mission: BLOCH_NARRATIVE.mission && {
    ...BLOCH_NARRATIVE.mission,
    conclusion: { ...BLOCH_NARRATIVE.mission.conclusion, nextLab: undefined, nextLabHref: undefined },
  },
};

/** Angles after a gate, without rounding noise: phase is 0 at the poles, and never just under 360 degrees. */
function applyGate(from: BlochAngles, gate: GateName, param: number): BlochAngles {
  const { theta, phi } = stateToAngles(applySingleQubitGate(anglesToState(from), gate, param));
  if (theta < 1e-6) return { theta: 0, phi: 0 };
  if (Math.PI - theta < 1e-6) return { theta: Math.PI, phi: 0 };
  return { theta, phi: 2 * Math.PI - phi < 1e-6 ? 0 : phi };
}

/** The mission step LabNarrative is on; null outside guided mode and after the last step. */
function useMissionStep(): string | null {
  const [step, setStep] = useState<string | null>(null);
  // LabNarrative announces its first step in an effect, before a parent's effect would run.
  useLayoutEffect(() => {
    const onProgress = (event: Event) => {
      const { lab, mode, step: id } = (event as CustomEvent<{ lab?: string; mode?: string; step?: string | null }>).detail;
      // The progress store sends the same event without a step.
      if (lab === SLUG && id !== undefined) setStep(mode === "guided" ? id : null);
    };
    window.addEventListener(LAB_PROGRESS_EVENT, onProgress);
    return () => window.removeEventListener(LAB_PROGRESS_EVENT, onProgress);
  }, []);
  return step;
}

export default function BlochSpherePage() {
  const [angles, setAngles] = useState(START);
  const [turns, setTurns] = useState<GateTurn[]>([]);
  const [rotationAngleDeg, setRotationAngleDeg] = useState(90);
  const { clock } = useStageClockController({ duration: TURN_MS, stepMs: TURN_MS });
  const target = targetForStep(useMissionStep());

  const state = useMemo(() => anglesToState(angles), [angles]);
  const { p0, p1 } = useMemo(() => probabilityFromState(state), [state]);
  const atPole = Math.sin(angles.theta) < 1e-6;
  const distance = target && blochDistance(anglesToVector(angles), anglesToVector(target));

  const prepare = (next: BlochAngles) => {
    setAngles({ theta: next.theta, phi: next.phi });
    setTurns([]);
  };

  const handleGate = (gate: GateName) => {
    const param = gate.startsWith("R") ? degToRad(rotationAngleDeg) : 0;
    setTurns((list) => [...list, makeTurn((list[list.length - 1]?.id ?? 0) + 1, gate, angles, param)]);
    setAngles(applyGate(angles, gate, param));
  };

  const name = findNamedState(angles)?.label ?? `theta ${formatAngleDegrees(angles.theta)}, phi ${formatAngleDegrees(angles.phi)}`;
  const last = turns[turns.length - 1];
  const description = [
    `State ${name}, P(0) = ${p0.toFixed(2)}, P(1) = ${p1.toFixed(2)}.`,
    last && `Last gate ${turnLabel(last)}, ${turnMotion(last)}${last.moves ? "" : "; the state did not move"}.`,
    target && `Target ${target.label}, ${formatAngleDegrees(distance ?? 0)} away.`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <LabShell
      slug={SLUG}
      modelLabel="Exact, noiseless single-qubit calculation in your browser."
      seoDescription="Rotate a single qubit on the Bloch sphere with Rx, Ry, and Rz gates and see the resulting state and measurement probabilities."
      description="Every gate turns the state about an axis. Apply a few in a row and follow the path they leave; height on the sphere sets the chance of measuring 0 or 1."
      stage={<BlochStage state={angles} turns={turns} target={target} clock={clock} description={description} />}
      readouts={
        // The stage announces these, so they stay silent.
        <>
          <Readout live={false} label="P(0)" value={p0.toFixed(3)} />
          <Readout live={false} label="P(1)" value={p1.toFixed(3)} />
          <Readout
            live={false}
            label="Phase"
            value={atPole ? "–" : formatAngleDegrees(angles.phi)}
            valueText={atPole ? "undefined at a pole" : undefined}
          />
          <Readout
            live={false}
            label="To target"
            value={distance === null ? "–" : formatAngleDegrees(distance)}
            valueText={distance === null ? "no target" : undefined}
          />
        </>
      }
      controls={
        <ControlPanel
          state={angles}
          rotationAngleDeg={rotationAngleDeg}
          onPrepare={prepare}
          onGate={handleGate}
          onRotationAngleChange={setRotationAngleDeg}
          onReset={() => prepare(START)}
        />
      }
    >
      <section aria-labelledby="bloch-state" className="mb-12">
        <h2 id="bloch-state" className="mb-4 text-h3 text-text-primary">
          State vector
        </h2>
        <p className="readout break-words text-body text-text-primary">{formatKet(state)}</p>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-small text-text-secondary sm:grid-cols-[auto_1fr]">
          <dt>Amplitude of |0⟩</dt>
          <dd className="readout text-text-primary">{formatComplex(state.alpha)}</dd>
          <dt>Amplitude of |1⟩</dt>
          <dd className="readout text-text-primary">{formatComplex(state.beta)}</dd>
          <dt>Gates applied</dt>
          <dd className={turns.length ? "readout break-words text-text-primary" : ""}>
            {turns.length ? turns.map(turnLabel).join(" → ") : "None yet"}
          </dd>
        </dl>
      </section>
      <LabNarrative config={NARRATIVE} ctx={{ ...angles, p0, p1 }} />
    </LabShell>
  );
}
