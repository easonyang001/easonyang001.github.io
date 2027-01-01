import { useId, useMemo, useState, type KeyboardEvent } from "react";
import LabNarrative, { KERNEL_NARRATIVE } from "../../components/LabNarrative.tsx";
import ToolPageLayout from "../../components/ToolPageLayout.tsx";
import { Segmented, SegmentedButton } from "../../components/Segmented.tsx";
import {
  KERNEL_DATASETS,
  kernelAlignment,
  kernelMatrix,
  type KernelKind,
} from "../../lib/qml/kernel.ts";

const SIZE = 360;
const PAD = 26;

function heatColor(value: number): string {
  const t = Math.max(0, Math.min(1, value));
  return `rgb(${Math.round(20 + t * 180)}, ${Math.round(22 + t * 70)}, ${Math.round(40 + t * 190)})`;
}

function pointX(x: number): number {
  return PAD + ((x + Math.PI) / (Math.PI * 2)) * (SIZE - PAD * 2);
}

function pointY(y: number): number {
  return SIZE - PAD - ((y + Math.PI) / (Math.PI * 2)) * (SIZE - PAD * 2);
}

export default function QuantumKernelPage() {
  const [datasetSlug, setDatasetSlug] = useState(KERNEL_DATASETS[0].slug);
  const [kernelKind, setKernelKind] = useState<KernelKind>("quantum");
  const [depth, setDepth] = useState(2);
  const [gamma, setGamma] = useState(0.8);
  const [selectedPair, setSelectedPair] = useState<[number, number]>([0, 0]);
  const [cursor, setCursor] = useState<[number, number]>([0, 0]);
  const [keyboardFocus, setKeyboardFocus] = useState(false);
  const controlId = useId();

  const datasetInfo =
    KERNEL_DATASETS.find((item) => item.slug === datasetSlug) ?? KERNEL_DATASETS[0];
  const dataset = useMemo(() => datasetInfo.generate(), [datasetInfo]);
  const matrix = useMemo(
    () => kernelMatrix(dataset, kernelKind, { gamma, depth }),
    [dataset, kernelKind, gamma, depth]
  );
  const quantumMatrix = useMemo(
    () => kernelMatrix(dataset, "quantum", { gamma, depth }),
    [dataset, gamma, depth]
  );
  const rbfMatrix = useMemo(() => kernelMatrix(dataset, "rbf", { gamma, depth }), [dataset, gamma, depth]);
  const alignment = kernelAlignment(matrix, dataset);
  const quantumAlignment = kernelAlignment(quantumMatrix, dataset);
  const rbfAlignment = kernelAlignment(rbfMatrix, dataset);
  const cell = SIZE / matrix.length;
  const [selectedI, selectedJ] = selectedPair;
  const selectedSimilarity = matrix[selectedI]?.[selectedJ] ?? 0;
  const n = matrix.length;
  const cursorI = Math.min(cursor[0], n - 1);
  const cursorJ = Math.min(cursor[1], n - 1);

  const selectPair = (i: number, j: number) => {
    setSelectedPair([i, j]);
    setCursor([i, j]);
  };

  const handleMatrixKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const clamp = (v: number) => Math.max(0, Math.min(n - 1, v));
    let next: [number, number] | null = null;
    switch (event.key) {
      case "ArrowRight": next = [cursorI, clamp(cursorJ + 1)]; break;
      case "ArrowLeft": next = [cursorI, clamp(cursorJ - 1)]; break;
      case "ArrowDown": next = [clamp(cursorI + 1), cursorJ]; break;
      case "ArrowUp": next = [clamp(cursorI - 1), cursorJ]; break;
      case "Home": next = [cursorI, 0]; break;
      case "End": next = [cursorI, n - 1]; break;
      case "Enter":
      case " ":
        event.preventDefault();
        setSelectedPair([cursorI, cursorJ]);
        return;
      default:
        return;
    }
    event.preventDefault();
    setKeyboardFocus(true);
    setCursor(next);
  };
  const narrativeCtx = {
    kernelKind,
    alignment,
    quantumAlignment,
    rbfAlignment,
    depth,
    gamma,
    datasetSlug,
    comparisonGap: quantumAlignment - rbfAlignment,
  };

  return (
    <ToolPageLayout
      eyebrow="Quantum Machine Learning"
      title="Quantum Kernel Explorer"
      path="/lab/quantum-kernel"
      seoDescription="Compare a quantum-inspired feature-map kernel with a classical RBF kernel using a pairwise similarity heatmap."
      description={
        <p className="mt-3 text-small text-text-secondary">
          Compare a quantum-inspired feature-map kernel with a classical RBF kernel. The heatmap
          shows pairwise similarity; alignment measures how well similarity agrees with class labels.
        </p>
      }
      panel={
        <>
          <div data-lab-control="dataset">
            <p className="mb-3 font-mono text-mono-label uppercase text-text-muted">Dataset</p>
            <Segmented>
              {KERNEL_DATASETS.map((item) => (
                <SegmentedButton
                  key={item.slug}
                  active={datasetSlug === item.slug}
                  onClick={() => setDatasetSlug(item.slug)}
                >
                  {item.name}
                </SegmentedButton>
              ))}
            </Segmented>
          </div>

          <div className="mt-6" data-lab-control="kernel">
            <p className="mb-3 font-mono text-mono-label uppercase text-text-muted">Kernel</p>
            <Segmented>
              <SegmentedButton active={kernelKind === "quantum"} onClick={() => setKernelKind("quantum")}>
                Quantum
              </SegmentedButton>
              <SegmentedButton active={kernelKind === "rbf"} onClick={() => setKernelKind("rbf")}>
                RBF
              </SegmentedButton>
            </Segmented>
          </div>

          <div className="mt-6" data-lab-control="depth">
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor={`${controlId}-depth`} className="font-mono text-mono-label uppercase text-text-muted">Feature Depth</label>
              <span className="readout font-mono text-small text-text-primary">{depth}</span>
            </div>
            <input
              type="range"
              min={1}
              max={5}
              step={1}
              id={`${controlId}-depth`}
              value={depth}
              onChange={(event) => setDepth(Number(event.target.value))}
              className="slider"
            />
          </div>

          <div className="mt-6" data-lab-control="gamma">
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor={`${controlId}-gamma`} className="font-mono text-mono-label uppercase text-text-muted">RBF Gamma</label>
              <span className="readout font-mono text-small text-text-primary">{gamma.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={3}
              step={0.05}
              id={`${controlId}-gamma`}
              value={gamma}
              onChange={(event) => setGamma(Number(event.target.value))}
              className="slider"
            />
          </div>

          <div className="mt-6 rounded-panel border border-panel-border divide-y divide-panel-divider">
            <div className="flex items-center justify-between px-4 py-2">
              <span className="font-mono text-mono-label uppercase text-text-muted">Selected</span>
              <span className="readout font-mono text-small text-text-primary">{alignment.toFixed(3)}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-2">
              <span className="font-mono text-mono-label uppercase text-text-muted">Quantum</span>
              <span className="readout font-mono text-small text-text-primary">
                {quantumAlignment.toFixed(3)}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-2">
              <span className="font-mono text-mono-label uppercase text-text-muted">RBF</span>
              <span className="readout font-mono text-small text-text-primary">{rbfAlignment.toFixed(3)}</span>
            </div>
          </div>
        </>
      }
    >
      <LabNarrative config={KERNEL_NARRATIVE} ctx={narrativeCtx} announceState>
        <div className="grid gap-10 xl:grid-cols-2">
          <section data-lab-visual="kernel-matrix">
            <p className="mb-4 font-mono text-mono-label uppercase text-text-muted">Kernel Matrix</p>
            <div
              tabIndex={0}
              role="application"
              aria-roledescription="kernel matrix"
              aria-label={`${kernelKind} kernel similarity matrix, ${n} by ${n}, alignment ${alignment.toFixed(3)}. Arrow keys move, Enter or Space selects the pair.`}
              aria-describedby={`${controlId}-cursor`}
              onKeyDown={handleMatrixKey}
              onFocus={(event) => setKeyboardFocus(event.currentTarget.matches(":focus-visible"))}
              onBlur={() => setKeyboardFocus(false)}
              className="w-full max-w-md rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" className="block w-full rounded-md border border-border bg-readout-bg">
                {matrix.map((row, i) =>
                  row.map((value, j) => (
                    <rect
                      key={`${i}-${j}`}
                      x={j * cell}
                      y={i * cell}
                      width={cell + 0.4}
                      height={cell + 0.4}
                      fill={heatColor(value)}
                      stroke={i === selectedI && j === selectedJ ? "#FCFDBF" : "none"}
                      strokeWidth="2"
                      className="cursor-pointer"
                      onClick={() => selectPair(i, j)}
                    />
                  ))
                )}
                {keyboardFocus && (
                  <rect
                    x={cursorJ * cell}
                    y={cursorI * cell}
                    width={cell}
                    height={cell}
                    fill="none"
                    stroke="#020617"
                    strokeWidth="5"
                    pointerEvents="none"
                  />
                )}
                {keyboardFocus && (
                  <rect
                    x={cursorJ * cell}
                    y={cursorI * cell}
                    width={cell}
                    height={cell}
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="2.5"
                    pointerEvents="none"
                  />
                )}
              </svg>
            </div>
            <p id={`${controlId}-cursor`} className="sr-only" aria-live="polite">
              {keyboardFocus
                ? `Cell ${cursorI + 1}, ${cursorJ + 1}: similarity ${(matrix[cursorI]?.[cursorJ] ?? 0).toFixed(3)}`
                : ""}
            </p>
            <div className="mt-4 border-y border-border py-3 text-small text-text-secondary" aria-live="polite">
              Pair {selectedI + 1} and {selectedJ + 1}: similarity <span className="font-mono text-text-primary">{selectedSimilarity.toFixed(3)}</span>; labels {dataset[selectedI]?.label} and {dataset[selectedJ]?.label}.
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {([0, 1] as const).map((axis) => (
                <div key={axis}>
                  <label
                    htmlFor={`${controlId}-pair-${axis}`}
                    className="mb-2 block font-mono text-mono-label uppercase text-text-muted"
                  >
                    {axis === 0 ? "Point A" : "Point B"}
                  </label>
                  <select
                    id={`${controlId}-pair-${axis}`}
                    value={selectedPair[axis]}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (axis === 0) selectPair(value, selectedJ);
                      else selectPair(selectedI, value);
                    }}
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
                  >
                    {dataset.map((point, index) => (
                      <option key={index} value={index}>
                        {index + 1} (label {point.label})
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>

          <section data-lab-visual="dataset">
            <p className="mb-4 font-mono text-mono-label uppercase text-text-muted">Dataset</p>
            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              role="img"
              aria-label={`Scatter plot of ${dataset.length} ${datasetInfo.name} points in two classes; points ${selectedI + 1} and ${selectedJ + 1} highlighted`}
              className="w-full max-w-md rounded-md border border-border bg-readout-bg"
            >
              <line x1={PAD} y1={SIZE / 2} x2={SIZE - PAD} y2={SIZE / 2} stroke="#1E293B" />
              <line x1={SIZE / 2} y1={PAD} x2={SIZE / 2} y2={SIZE - PAD} stroke="#1E293B" />
              {dataset.map((point, index) => (
                <circle
                  key={index}
                  cx={pointX(point.x[0])}
                  cy={pointY(point.x[1])}
                  r="5"
                  fill={point.label === 1 ? "#D946EF" : "#8B5CF6"}
                  stroke={index === selectedI || index === selectedJ ? "#FCFDBF" : "#F8FAFC"}
                  strokeWidth={index === selectedI || index === selectedJ ? "2.5" : "0.8"}
                />
              ))}
            </svg>
          </section>
        </div>
      </LabNarrative>
    </ToolPageLayout>
  );
}
