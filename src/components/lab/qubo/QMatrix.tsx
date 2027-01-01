import { useState } from "react";
import type { Bitstring, QuboMatrix } from "../../../lib/optimization/qubo.ts";
import { formatSigned, sameLink, type Link } from "./types.ts";

interface QMatrixProps {
  variables: string[];
  matrix: QuboMatrix;
  bits: Bitstring;
  /** Cell height in px; 44 is a full touch target. */
  rowHeight: number;
  link: Link | null;
  onLink: (link: Link | null) => void;
  onChange: (row: number, col: number, value: number) => void;
}

const LIMIT = 99;

interface CellProps {
  label: string;
  value: number;
  disabled: boolean;
  className: string;
  onChange: (value: number) => void;
  onLink: (on: boolean) => void;
}

/** Keeps what is being typed, so "-" or "" on the way to "-3" is not overwritten with 0. */
function Cell({ label, value, disabled, className, onChange, onLink }: CellProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      aria-label={label}
      step={0.5}
      min={-LIMIT}
      max={LIMIT}
      disabled={disabled}
      value={draft ?? value}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        if (text !== "") onChange(Math.max(-LIMIT, Math.min(LIMIT, Number(text))));
      }}
      onFocus={() => onLink(true)}
      onBlur={() => {
        setDraft(null);
        onLink(false);
      }}
      onPointerEnter={() => onLink(true)}
      onPointerLeave={() => onLink(false)}
      className={className}
    />
  );
}

function explain(link: Link | null, { variables, matrix }: QMatrixProps): string {
  if (!link) return "Lit cells add to the energy of the current state.";
  const { row, col } = link;
  const value = formatSigned(matrix[row][col]);
  return row === col
    ? `${variables[row]} = 1 adds ${value}.`
    : `${variables[row]} = 1 and ${variables[col]} = 1 together add ${value}.`;
}

/** The editable upper triangle of Q. Cells lit in violet are switched on by the current state. */
export default function QMatrix(props: QMatrixProps) {
  const { variables, matrix, bits, rowHeight, link, onLink, onChange } = props;
  const head = (on: boolean) =>
    `flex items-center justify-center overflow-hidden text-[11px] ${on ? "text-text-primary" : "text-text-secondary"}`;

  return (
    <div data-lab-visual="qubo-matrix">
      <div
        data-lab-control="matrix"
        role="group"
        aria-label="Q matrix"
        className="grid gap-px"
        style={{
          gridTemplateColumns: `44px repeat(${variables.length}, minmax(0, 1fr))`,
          gridTemplateRows: "24px",
          gridAutoRows: rowHeight,
        }}
      >
        <span />
        {variables.map((name, j) => (
          <span key={name} aria-hidden="true" className={head(bits[j] === 1)}>
            {name}
          </span>
        ))}
        {matrix.flatMap((row, i) => [
          <span key={`row-${i}`} aria-hidden="true" className={head(bits[i] === 1)}>
            {variables[i]}
          </span>,
          ...row.map((value, j) => {
            const unused = j < i;
            const active = !unused && bits[i] === 1 && bits[j] === 1;
            const linked = !unused && sameLink(link, i, j);
            return (
              <Cell
                key={`${i}-${j}`}
                label={`Q[${variables[i]}, ${variables[j]}]`}
                value={value}
                disabled={unused}
                onChange={(next) => onChange(i, j, next)}
                onLink={(on) => onLink(on && !unused ? { row: i, col: j } : null)}
                className={`h-full w-full min-w-0 rounded-none border text-center font-mono text-small tabular-nums outline-none transition-colors duration-150 [appearance:textfield] focus:ring-2 focus:ring-inset focus:ring-accent [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                  unused
                    ? "cursor-not-allowed border-transparent bg-transparent text-text-secondary opacity-40"
                    : active
                      ? "bg-[#2A2350] text-text-primary"
                      : "bg-surface text-text-secondary"
                } ${unused ? "" : linked ? "border-text-primary" : active ? "border-accent-hover" : "border-border-strong"}`}
              />
            );
          }),
        ])}
      </div>
      <p className="mt-2 text-[12px] leading-4 text-text-secondary">{explain(link, props)}</p>
    </div>
  );
}
