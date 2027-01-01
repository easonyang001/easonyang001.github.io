import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { MAX_BOND_LENGTH_ANGSTROM, MIN_BOND_LENGTH_ANGSTROM } from "../../lib/chemistry/h2data.ts";
import { bondScale, PLOT_LEFT, plotText } from "./vqePlot.ts";

const KEY_STEPS: Record<string, number> = {
  ArrowLeft: -0.01,
  ArrowDown: -0.01,
  ArrowRight: 0.01,
  ArrowUp: 0.01,
  PageDown: -0.1,
  PageUp: 0.1,
  Home: -Infinity,
  End: Infinity,
};

interface MoleculeFigureProps {
  bondLength: number;
  onChange: (bondLength: number) => void;
  width: number;
  height: number;
}

/** H2 drawn to scale along the bond axis. The right atom is the control. */
export default function MoleculeFigure({ bondLength, onChange, width, height }: MoleculeFigureProps) {
  const x = bondScale(width);
  const pixelsPerAngstrom = x(1) - x(0);
  // Pointer position minus bond end, so grabbing off-centre does not jump.
  const grab = useRef<number | null>(null);
  const centerY = height - 26;

  const move = (next: number) => {
    const limited = Math.min(MAX_BOND_LENGTH_ANGSTROM, Math.max(MIN_BOND_LENGTH_ANGSTROM, next));
    const rounded = Math.round(limited * 100) / 100;
    if (rounded !== bondLength) onChange(rounded);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    grab.current = event.clientX - bondLength * pixelsPerAngstrom;
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (grab.current !== null) move((event.clientX - grab.current) / pixelsPerAngstrom);
  };
  const release = () => {
    grab.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEPS[event.key];
    if (step === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    move(bondLength + step);
  };

  const atom =
    "flex h-9 w-9 items-center justify-center rounded-full border bg-surface-raised text-small text-text-primary";
  return (
    <div className="relative" style={{ width, height }}>
      <p aria-hidden="true" className={`absolute top-0 ${plotText}`} style={{ left: PLOT_LEFT }}>
        Drag the right atom
      </p>
      <p aria-hidden="true" className={`absolute right-6 top-0 ${plotText}`}>
        R = {bondLength.toFixed(2)} Å
      </p>
      <div
        aria-hidden="true"
        className="absolute h-0.5 bg-border-strong"
        style={{ left: x(0), top: centerY - 1, width: bondLength * pixelsPerAngstrom }}
      />
      <div aria-hidden="true" className={`absolute -translate-x-1/2 -translate-y-1/2 border-border-strong ${atom}`} style={{ left: x(0), top: centerY }}>
        H
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Hydrogen atom, sets the bond length"
        aria-valuemin={MIN_BOND_LENGTH_ANGSTROM}
        aria-valuemax={MAX_BOND_LENGTH_ANGSTROM}
        aria-valuenow={bondLength}
        aria-valuetext={`${bondLength.toFixed(2)} angstrom`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={onKeyDown}
        className="group absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-pan-y select-none items-center justify-center rounded-full outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        style={{ left: x(bondLength), top: centerY }}
      >
        <span className={`${atom} border-accent-hover transition-colors duration-150 group-hover:bg-accent-subtle`}>H</span>
      </div>
    </div>
  );
}
