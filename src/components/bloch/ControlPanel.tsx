import { degToRad, radToDeg } from "../../lib/quantum/format.ts";
import type { BlochAngles, GateName } from "../../lib/quantum/types.ts";
import { secondaryButton } from "../lab/annealing/PlaybackControls.tsx";
import { LabSegmented } from "../lab/controls/LabSegmented.tsx";
import { LabSlider } from "../lab/controls/LabSlider.tsx";
import { NAMED_STATES, findNamedState } from "./blochModel.ts";

const GATES: GateName[] = ["X", "Y", "Z", "H", "Rx", "Ry", "Rz"];
const STATE_OPTIONS = NAMED_STATES.map(({ label }) => ({ value: label, label }));

const degrees = (value: number) => `${value.toFixed(1)}°`;
const spokenDegrees = (value: number) => `${value.toFixed(1)} degrees`;
const angle = { min: 0, step: 0.1, format: degrees, valueText: spokenDegrees };

interface ControlPanelProps {
  state: BlochAngles;
  rotationAngleDeg: number;
  /** Prepares a state directly, which starts a new path. */
  onPrepare: (state: BlochAngles) => void;
  onGate: (gate: GateName) => void;
  onRotationAngleChange: (degrees: number) => void;
  onReset: () => void;
}

export default function ControlPanel({
  state,
  rotationAngleDeg,
  onPrepare,
  onGate,
  onRotationAngleChange,
  onReset,
}: ControlPanelProps) {
  const { theta, phi } = state;
  return (
    <>
      <div data-lab-control="gate" role="group" aria-labelledby="bloch-gate">
        <p id="bloch-gate" className="mb-2 font-mono text-mono-label uppercase text-text-secondary">
          Apply gate
        </p>
        <div className="grid grid-cols-4 gap-2">
          {GATES.map((gate) => (
            <button
              key={gate}
              type="button"
              aria-label={`Apply ${gate}`}
              onClick={() => onGate(gate)}
              className="min-h-11 rounded-md border border-border-strong text-small font-medium text-text-primary transition-colors duration-150 hover:bg-surface-raised"
            >
              {gate}
            </button>
          ))}
        </div>
      </div>
      <div data-lab-control="rotation-angle">
        <LabSlider
          {...angle}
          label="Rotation angle (Rx, Ry, Rz)"
          value={rotationAngleDeg}
          max={360}
          onChange={onRotationAngleChange}
        />
      </div>
      <div data-lab-control="preset-state">
        <LabSegmented
          label="Prepare state"
          options={STATE_OPTIONS}
          value={findNamedState(state)?.label ?? ""}
          onChange={(label) => onPrepare(NAMED_STATES.find((item) => item.label === label)!)}
        />
      </div>
      <div data-lab-control="theta">
        <LabSlider
          {...angle}
          label="Theta (polar)"
          value={radToDeg(theta)}
          max={180}
          onChange={(value) => onPrepare({ theta: degToRad(value), phi })}
        />
      </div>
      <div data-lab-control="phi">
        <LabSlider
          {...angle}
          label="Phi (azimuthal)"
          value={radToDeg(phi)}
          max={360}
          onChange={(value) => onPrepare({ theta, phi: degToRad(value) })}
        />
      </div>
      <button type="button" onClick={onReset} className={`${secondaryButton} w-full`}>
        Reset to |0⟩
      </button>
    </>
  );
}
