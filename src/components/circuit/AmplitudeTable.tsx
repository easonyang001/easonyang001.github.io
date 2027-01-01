import { formatComplex, formatProbability } from "../../lib/quantum/format.ts";
import type { Complex } from "../../lib/quantum/types.ts";

interface AmplitudeTableProps {
  basisLabels: string[];
  statevector: Complex[];
  probabilities: number[];
}

export default function AmplitudeTable({ basisLabels, statevector, probabilities }: AmplitudeTableProps) {
  return (
    <>
      <ul className="space-y-2 md:hidden">
        {basisLabels.map((label, i) => (
          <li key={label} className="rounded-lg border border-panel-border px-4 py-3">
            <p className="font-mono text-body text-text-primary">|{label}⟩</p>
            <dl className="mt-1 space-y-1 text-small">
              <div className="flex flex-wrap justify-between gap-x-4">
                <dt className="text-text-secondary">Amplitude</dt>
                <dd className="readout font-mono text-text-primary">{formatComplex(statevector[i])}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-4">
                <dt className="text-text-secondary">Probability</dt>
                <dd className="readout font-mono text-text-primary">{formatProbability(probabilities[i])}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      <div className="hidden max-w-prose rounded-lg border border-panel-border md:block">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-panel-divider">
              <th scope="col" className="px-4 py-2 font-mono text-mono-label uppercase text-text-secondary">State</th>
              <th scope="col" className="px-4 py-2 font-mono text-mono-label uppercase text-text-secondary">Amplitude</th>
              <th scope="col" className="px-4 py-2 font-mono text-mono-label uppercase text-text-secondary">Probability</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-panel-divider">
            {basisLabels.map((label, i) => (
              <tr key={label}>
                <td className="px-4 py-2 font-mono text-small text-text-primary">|{label}⟩</td>
                <td className="readout px-4 py-2 font-mono text-small text-text-primary">
                  {formatComplex(statevector[i])}
                </td>
                <td className="readout px-4 py-2 font-mono text-small text-text-primary">
                  {formatProbability(probabilities[i])}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
