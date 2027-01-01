import { useMemo, useState, useSyncExternalStore } from "react";
import LabNarrative, { QUBO_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import LabShell from "../../components/lab/LabShell.tsx";
import { secondaryButton } from "../../components/lab/annealing/PlaybackControls.tsx";
import { LabSegmented } from "../../components/lab/controls/LabSegmented.tsx";
import { LabSlider } from "../../components/lab/controls/LabSlider.tsx";
import { Readout } from "../../components/lab/controls/Readout.tsx";
import EnergyLadder from "../../components/lab/qubo/EnergyLadder.tsx";
import ProblemGraph from "../../components/lab/qubo/ProblemGraph.tsx";
import QMatrix from "../../components/lab/qubo/QMatrix.tsx";
import QuboDetails from "../../components/lab/qubo/QuboDetails.tsx";
import { formatEnergy, type Link } from "../../components/lab/qubo/types.ts";
import LabStage from "../../components/lab/stage/LabStage.tsx";
import { downloadCsv } from "../../lib/csv.ts";
import {
  QUBO_TEMPLATES,
  cloneMatrix,
  energySpectrum,
  evaluateQubo,
  formatBitstring,
  greedyQubo,
  type Bitstring,
  type QuboMatrix,
  type QuboTemplate,
} from "../../lib/optimization/qubo.ts";

// The shell's next step follows labPath, so the narrative needs no link of its own.
const NARRATIVE: NarrativeConfig = {
  ...QUBO_NARRATIVE,
  mission: QUBO_NARRATIVE.mission && {
    ...QUBO_NARRATIVE.mission,
    conclusion: { ...QUBO_NARRATIVE.mission.conclusion, nextLab: undefined, nextLabHref: undefined },
  },
};

const TEMPLATE_OPTIONS = QUBO_TEMPLATES.map((item) => ({ value: item.slug, label: item.name }));

/** Two variables on, so the first view already shows a pair coefficient at work. */
const startBits = (template: QuboTemplate): Bitstring => template.variables.map((_, i) => (i < 2 ? 1 : 0));

const wideQuery = () => window.matchMedia("(min-width: 768px)");
function subscribeWide(onChange: () => void) {
  const query = wideQuery();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const PAD = 16;

export default function QuboPage() {
  const [templateSlug, setTemplateSlug] = useState(QUBO_TEMPLATES[0].slug);
  const template = QUBO_TEMPLATES.find((item) => item.slug === templateSlug) ?? QUBO_TEMPLATES[0];
  const [matrix, setMatrix] = useState<QuboMatrix>(() => cloneMatrix(template.matrix));
  const [bits, setBits] = useState<Bitstring>(() => startBits(template));
  const [requiredCount, setRequiredCount] = useState<number | null>(null);
  const [penaltyStrength, setPenaltyStrength] = useState(0);
  const [link, setLink] = useState<Link | null>(null);
  // The matrix needs 44px cells on phones, which do not fit the stage there.
  const wide = useSyncExternalStore(subscribeWide, () => wideQuery().matches);

  const ranked = useMemo(
    () => evaluateQubo(matrix, requiredCount, penaltyStrength),
    [matrix, penaltyStrength, requiredCount],
  );
  const spectrum = useMemo(() => energySpectrum(ranked), [ranked]);
  const greedy = useMemo(() => greedyQubo(matrix), [matrix]);
  const { levels, levelOf } = spectrum;
  const best = ranked[0];
  const name = formatBitstring(bits);
  const current = ranked.findIndex((item) => formatBitstring(item.bits) === name);
  const state = ranked[current];
  const level = levelOf[current];
  const matrixEdited = JSON.stringify(matrix) !== JSON.stringify(template.matrix);

  const narrativeCtx = {
    bestBits: formatBitstring(best.bits),
    bestEnergy: best.energy,
    bestFeasible: best.feasible,
    greedyBits: formatBitstring(greedy.bits),
    matrixSize: matrix.length,
    templateSlug,
    requiredCount,
    feasibleCount: ranked.filter((solution) => solution.feasible).length,
    energyGap: (ranked[1]?.energy ?? best.energy) - best.energy,
    matrixEdited,
    penaltyStrength,
  };

  const handleTemplate = (slug: string) => {
    const next = QUBO_TEMPLATES.find((item) => item.slug === slug) ?? QUBO_TEMPLATES[0];
    setTemplateSlug(slug);
    setMatrix(cloneMatrix(next.matrix));
    setBits(startBits(next));
    setRequiredCount(null);
    setPenaltyStrength(0);
    setLink(null);
  };

  const flip = (index: number) =>
    setBits((value) => value.map((bit, i) => (i === index ? (bit === 1 ? 0 : 1) : bit)));

  const updateCell = (row: number, col: number, value: number) =>
    setMatrix((rows) => rows.map((r, i) => r.map((cell, j) => (i === row && j === col ? value : cell))));

  const exportSolutions = () => {
    downloadCsv("qubo-solutions.csv", [
      ["rank", "bitstring", "energy", "feasible", "violations"],
      ...ranked.map((solution, index) => [
        index + 1,
        formatBitstring(solution.bits),
        solution.energy,
        solution.feasible ? "yes" : "no",
        solution.violations.join("; "),
      ]),
    ]);
  };

  const qMatrix = (rowHeight: number) => (
    <QMatrix
      key={templateSlug}
      variables={template.variables}
      matrix={matrix}
      bits={bits}
      rowHeight={rowHeight}
      link={link}
      onLink={setLink}
      onChange={updateCell}
    />
  );

  return (
    <LabShell
      slug="qubo"
      modelLabel={`Exact enumeration of all ${ranked.length} assignments, run classically in your browser.`}
      seoDescription="Build a small binary quadratic objective, connect the problem graph to its Q matrix, and see the energy of every assignment."
      description="Each node is a yes/no choice, and each number in the matrix rewards or penalizes it. Flip a node to see where that decision lands on the energy ladder."
      stage={
        <LabStage
          label="Problem graph, Q matrix and energy ladder"
          description={`${template.name}. ${template.variables.map((v, i) => `${v} = ${bits[i]}`).join(", ")}. Energy ${state.energy.toFixed(2)}, level ${level + 1} of ${levels.length}. The lowest energy is ${best.energy.toFixed(2)}, reached by ${levels[0].degeneracy} of ${ranked.length} assignments.`}
          className="h-full"
        >
          {({ width, height }) => {
            const pad = wide ? PAD : 10;
            const inner = width - 2 * pad;
            const gap = wide ? 24 : 4;
            const upper = wide ? Math.max(212, Math.round((height - 2 * pad - gap) * 0.5)) : 124;
            return (
              <div style={{ padding: pad }}>
                <div className="flex items-center gap-6" style={{ height: upper }}>
                  <ProblemGraph
                    variables={template.variables}
                    matrix={matrix}
                    bits={bits}
                    width={wide ? (inner - 24) / 2 : inner}
                    height={upper}
                    link={link}
                    onLink={setLink}
                    onFlip={flip}
                  />
                  {wide && <div className="min-w-0 flex-1">{qMatrix(upper >= 246 ? 44 : 36)}</div>}
                </div>
                <div style={{ marginTop: gap }}>
                  <EnergyLadder
                    ranked={ranked}
                    spectrum={spectrum}
                    current={current}
                    constrained={requiredCount !== null}
                    width={inner}
                    height={height - 2 * pad - gap - upper}
                    onSelect={(index) => setBits(ranked[index].bits)}
                  />
                </div>
              </div>
            );
          }}
        </LabStage>
      }
      readouts={
        // The stage announces these, so they stay silent.
        <>
          <Readout live={false} label="State" value={name} valueText={name.split("").join(" ")} />
          <Readout live={false} label="Energy" value={formatEnergy(state.energy)} valueText={state.energy.toFixed(2)} />
          <Readout live={false} label="Lowest" value={formatEnergy(best.energy)} valueText={best.energy.toFixed(2)} />
          <Readout live={false} label="Level" value={String(level + 1)} unit={`/ ${levels.length}`} valueText={`${level + 1} of ${levels.length}`} />
        </>
      }
      controls={
        <>
          {!wide && qMatrix(44)}
          <div data-lab-control="template">
            <LabSegmented label="Template" options={TEMPLATE_OPTIONS} value={templateSlug} onChange={handleTemplate} />
            <p className="mt-2 text-small text-text-secondary">
              {template.description}
              {templateSlug === "coverage" &&
                " A toy version of the same kind of problem as AED placement, not that project's model."}
            </p>
          </div>
          <div data-lab-control="constraint">
            <label
              htmlFor="qubo-feasible-count"
              className="mb-2 block font-mono text-mono-label uppercase text-text-secondary"
            >
              Feasible count
            </label>
            <select
              id="qubo-feasible-count"
              value={requiredCount ?? "any"}
              onChange={(event) =>
                setRequiredCount(event.target.value === "any" ? null : Number(event.target.value))
              }
              className="min-h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
            >
              <option value="any">Any selected count</option>
              {[...matrix, null].map((_, index) => (
                <option key={index} value={index}>
                  Exactly {index}
                </option>
              ))}
            </select>
          </div>
          <div data-lab-control="penalty">
            <LabSlider
              label="Penalty strength"
              value={penaltyStrength}
              min={0}
              max={20}
              step={0.5}
              onChange={setPenaltyStrength}
              format={(value) => value.toFixed(1)}
              disabled={requiredCount === null}
            />
            <p className="text-small text-text-secondary">
              {requiredCount === null
                ? "Set a count first."
                : "Adds strength × (selected − count)² to each energy."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setBits(best.bits)} disabled={level === 0} className={secondaryButton}>
              Go to lowest
            </button>
            <button
              type="button"
              onClick={() => setMatrix(cloneMatrix(template.matrix))}
              disabled={!matrixEdited}
              className={secondaryButton}
            >
              Reset matrix
            </button>
            <button type="button" onClick={exportSolutions} className={secondaryButton}>
              Export CSV
            </button>
          </div>
        </>
      }
    >
      <QuboDetails variables={template.variables} matrix={matrix} state={state} ranked={ranked} greedy={greedy} />
      <LabNarrative config={NARRATIVE} ctx={narrativeCtx} />
    </LabShell>
  );
}
