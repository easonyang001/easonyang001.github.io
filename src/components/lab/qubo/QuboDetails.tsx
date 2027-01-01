import { activeTerms, formatBitstring, type QuboMatrix, type QuboSolution } from "../../../lib/optimization/qubo.ts";
import { formatEnergy } from "./types.ts";

interface QuboDetailsProps {
  variables: string[];
  matrix: QuboMatrix;
  state: QuboSolution;
  ranked: QuboSolution[];
  greedy: QuboSolution;
}

const SHOWN = 6;
const row = "flex items-baseline justify-between gap-4 py-2 text-small";
const number = "readout font-mono text-text-primary";

/** How the current energy adds up, and the top of the exact ranking. */
export default function QuboDetails({ variables, matrix, state, ranked, greedy }: QuboDetailsProps) {
  const terms = activeTerms(state.bits, matrix);
  return (
    <div className="mb-12 grid gap-12 md:grid-cols-2">
      <section aria-labelledby="qubo-sum">
        <h2 id="qubo-sum" className="text-h3 text-text-primary">
          How {formatBitstring(state.bits)} adds up
        </h2>
        <dl className="mt-4 divide-y divide-border border-y border-border">
          {terms.map(({ row: i, col: j, value }) => (
            <div key={`${i}-${j}`} className={row}>
              <dt className="text-text-secondary">
                {i === j ? variables[i] : `${variables[i]} and ${variables[j]}`}
              </dt>
              <dd className={number}>{formatEnergy(value)}</dd>
            </div>
          ))}
          {terms.length === 0 && (
            <div className={row}>
              <dt className="text-text-secondary">No coefficient is switched on</dt>
              <dd className={number}>0.00</dd>
            </div>
          )}
          {state.penaltyEnergy > 0 && (
            <div className={row}>
              <dt className="text-text-secondary">Count penalty ({state.violations.join("; ")})</dt>
              <dd className={number}>{formatEnergy(state.penaltyEnergy)}</dd>
            </div>
          )}
          <div className={row}>
            <dt className="text-text-primary">Energy</dt>
            <dd className={number}>{formatEnergy(state.energy)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="qubo-ranking">
        <h2 id="qubo-ranking" className="text-h3 text-text-primary">
          Exact ranking, first {SHOWN} of {ranked.length}
        </h2>
        <ol className="mt-4 divide-y divide-border border-y border-border">
          {ranked.slice(0, SHOWN).map((item) => (
            <li key={formatBitstring(item.bits)} className={row}>
              <span className={number}>{formatBitstring(item.bits)}</span>
              <span className="min-w-0 flex-1 text-text-secondary">{item.violations.join("; ")}</span>
              <span className={number}>{formatEnergy(item.energy)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-small text-text-secondary">
          For comparison, a greedy search that starts from all zeros and ignores the count rule stops at{" "}
          <span className={number}>{formatBitstring(greedy.bits)}</span> with objective energy{" "}
          <span className={number}>{formatEnergy(greedy.energy)}</span>.
        </p>
      </section>
    </div>
  );
}
