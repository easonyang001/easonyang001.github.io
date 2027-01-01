import { useDeferredValue, useMemo, useState } from "react";
import LabNarrative, { KERNEL_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import LabShell from "../../components/lab/LabShell.tsx";
import { LabSegmented } from "../../components/lab/controls/LabSegmented.tsx";
import { LabSlider } from "../../components/lab/controls/LabSlider.tsx";
import { Readout } from "../../components/lab/controls/Readout.tsx";
import KernelStage from "../../components/lab/kernel/KernelStage.tsx";
import type { Pair } from "../../components/lab/kernel/kernelPlot.ts";
import {
  KERNEL_DATASETS,
  kernelAlignment,
  kernelMatrix,
  sortByClass,
  type KernelKind,
} from "../../lib/qml/kernel.ts";

// The shell's next step follows labPath, so the narrative needs no link of its own.
const NARRATIVE: NarrativeConfig = {
  ...KERNEL_NARRATIVE,
  mission: KERNEL_NARRATIVE.mission && {
    ...KERNEL_NARRATIVE.mission,
    conclusion: { ...KERNEL_NARRATIVE.mission.conclusion, nextLab: undefined, nextLabHref: undefined },
  },
};

const DATASET_OPTIONS = KERNEL_DATASETS.map((item) => ({ value: item.slug, label: item.name }));
const KERNEL_OPTIONS = [
  { value: "quantum", label: "Quantum" },
  { value: "rbf", label: "RBF" },
] as const;

export default function QuantumKernelPage() {
  const [settings, setSettings] = useState({ datasetSlug: KERNEL_DATASETS[0].slug, depth: 2, gamma: 0.8 });
  const [kernelKind, setKernelKind] = useState<KernelKind>("quantum");
  const [selected, setSelected] = useState<Pair>([5, 27]);
  const [preview, setPreview] = useState<Pair | null>(null);

  // Two 40 x 40 matrices can take longer than a frame, so the sliders go first.
  const { datasetSlug, depth, gamma } = useDeferredValue(settings);
  const info = KERNEL_DATASETS.find((item) => item.slug === datasetSlug) ?? KERNEL_DATASETS[0];
  const dataset = useMemo(() => sortByClass(info.generate()), [info]);
  const quantum = useMemo(() => kernelMatrix(dataset, "quantum", { gamma: 0, depth }), [dataset, depth]);
  const rbf = useMemo(() => kernelMatrix(dataset, "rbf", { gamma, depth: 0 }), [dataset, gamma]);
  const matrices = useMemo(() => ({ quantum, rbf }), [quantum, rbf]);
  const alignments = useMemo(
    () => ({ quantum: kernelAlignment(quantum, dataset), rbf: kernelAlignment(rbf, dataset) }),
    [quantum, rbf, dataset],
  );

  const ctx = useMemo(
    () => ({
      kernelKind,
      alignment: alignments[kernelKind],
      quantumAlignment: alignments.quantum,
      rbfAlignment: alignments.rbf,
      depth,
      gamma,
      datasetSlug,
      comparisonGap: alignments.quantum - alignments.rbf,
    }),
    [kernelKind, alignments, depth, gamma, datasetSlug],
  );

  const [a, b] = preview ?? selected;
  const kernelName = kernelKind === "quantum" ? "quantum" : "RBF";

  return (
    <LabShell
      slug="quantum-kernel"
      modelLabel="Quantum-inspired feature map, computed classically in your browser. Not a circuit simulation."
      seoDescription="Compare a quantum-inspired feature-map kernel with a classical RBF kernel: linked similarity matrices, data points, and kernel alignment."
      description="A kernel scores how alike two data points are. Each matrix cell is one pair: point at a cell to find its two points, or pick two points to find their cell."
      stage={
        <KernelStage
          dataset={dataset}
          datasetName={info.name}
          matrices={matrices}
          alignments={alignments}
          measured={kernelKind}
          selected={selected}
          preview={preview}
          onPreview={setPreview}
          onSelect={setSelected}
        />
      }
      readouts={
        // The stage announces these, so they stay silent.
        <>
          <Readout live={false} label="Pair" value={`${a + 1}, ${b + 1}`} valueText={`points ${a + 1} and ${b + 1}`} />
          <Readout live={false} label="Classes" value={dataset[a].label === dataset[b].label ? "Same" : "Different"} />
          <Readout
            live={false}
            label="Similarity"
            value={matrices[kernelKind][a][b].toFixed(3)}
            valueText={`${matrices[kernelKind][a][b].toFixed(3)}, ${kernelName} kernel`}
          />
          <Readout
            live={false}
            label="Alignment"
            value={alignments[kernelKind].toFixed(3)}
            valueText={`${alignments[kernelKind].toFixed(3)}, ${kernelName} kernel`}
          />
        </>
      }
      controls={
        <>
          <div data-lab-control="kernel">
            <LabSegmented label="Kernel to measure" options={KERNEL_OPTIONS} value={kernelKind} onChange={setKernelKind} />
          </div>
          <div data-lab-control="dataset">
            <LabSegmented
              label="Dataset"
              options={DATASET_OPTIONS}
              value={settings.datasetSlug}
              onChange={(value) => setSettings((current) => ({ ...current, datasetSlug: value }))}
            />
          </div>
          <div data-lab-control="depth">
            <LabSlider
              label="Quantum feature depth"
              value={settings.depth}
              min={1}
              max={5}
              onChange={(value) => setSettings((current) => ({ ...current, depth: value }))}
            />
          </div>
          <div data-lab-control="gamma">
            <LabSlider
              label="RBF gamma"
              value={settings.gamma}
              min={0.05}
              max={3}
              step={0.05}
              onChange={(value) => setSettings((current) => ({ ...current, gamma: value }))}
              format={(value) => value.toFixed(2)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            {([0, 1] as const).map((axis) => (
              <div key={axis}>
                <label
                  htmlFor={`kernel-point-${axis}`}
                  className="mb-2 block font-mono text-mono-label uppercase text-text-secondary"
                >
                  {axis === 0 ? "Point A" : "Point B"}
                </label>
                <select
                  id={`kernel-point-${axis}`}
                  value={selected[axis]}
                  onChange={(event) => {
                    const point = Number(event.target.value);
                    setSelected(axis === 0 ? [point, selected[1]] : [selected[0], point]);
                  }}
                  className="min-h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
                >
                  {dataset.map((point, index) => (
                    <option key={index} value={index}>
                      {index + 1} (class {point.label})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </>
      }
    >
      <LabNarrative config={NARRATIVE} ctx={ctx} />
    </LabShell>
  );
}
