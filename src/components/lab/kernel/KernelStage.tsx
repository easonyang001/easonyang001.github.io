import { useCallback, useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { KernelKind } from "../../../lib/qml/kernel.ts";
import type { Dataset } from "../../../lib/qml/types.ts";
import { labPalette } from "../../../lib/viz/labPalette.ts";
import { MAGMA_CSS_GRADIENT } from "../../../lib/viz/magma.ts";
import LabStage, { type StageFrame } from "../stage/LabStage.tsx";
import { cellAt, createKernelPainter, kernelLayout, KERNELS, pointAt, type Pair } from "./kernelPlot.ts";

interface KernelStageProps {
  dataset: Dataset;
  datasetName: string;
  matrices: Record<KernelKind, number[][]>;
  alignments: Record<KernelKind, number>;
  /** The kernel the readouts and the task use. */
  measured: KernelKind;
  selected: Pair;
  /** Cell under the pointer or the arrow keys; null shows the selected pair. */
  preview: Pair | null;
  onPreview: (pair: Pair | null) => void;
  onSelect: (pair: Pair) => void;
}

const plotLabel = "absolute whitespace-nowrap font-mono text-[11px] leading-4 text-text-secondary";

const at = (event: MouseEvent<HTMLElement>, left: number, top: number): [number, number] => {
  const box = event.currentTarget.getBoundingClientRect();
  return [event.clientX - box.left + left, event.clientY - box.top + top];
};

/** Both kernel matrices and the data they compare. One pair of points is marked in all three. */
export default function KernelStage({
  dataset,
  datasetName,
  matrices,
  alignments,
  measured,
  selected,
  preview,
  onPreview,
  onSelect,
}: KernelStageProps) {
  const n = dataset.length;
  const shown = preview ?? selected;
  const [a, b] = shown;
  /** First of two points picked in the scatter plot. */
  const [anchor, setAnchor] = useState<number | null>(null);

  const paint = useMemo(() => createKernelPainter(matrices, dataset), [matrices, dataset]);
  const draw = useCallback(
    (context: CanvasRenderingContext2D, frame: StageFrame) => paint(context, frame, measured, [a, b]),
    [paint, measured, a, b],
  );

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setAnchor(null);
      onSelect(shown);
      return;
    }
    const clamp = (index: number) => Math.max(0, Math.min(n - 1, index));
    const next = {
      ArrowRight: [a, clamp(b + 1)],
      ArrowLeft: [a, clamp(b - 1)],
      ArrowDown: [clamp(a + 1), b],
      ArrowUp: [clamp(a - 1), b],
      Home: [a, 0],
      End: [a, n - 1],
    }[event.key] as Pair | undefined;
    if (!next) return;
    event.preventDefault();
    onPreview(next);
  };

  const isSelected = a === selected[0] && b === selected[1];
  const similarity = KERNELS.map(({ kind, name }) => ({ name, value: matrices[kind][a][b] }));
  const classes = dataset[a].label === dataset[b].label ? "same class" : "different classes";

  return (
    <LabStage
      label="Kernel matrices and data points"
      description={`Points ${a + 1} and ${b + 1}, ${classes}${isSelected ? ", selected" : ""}. ${similarity
        .map(({ name, value }) => `${name} similarity ${value.toFixed(3)}`)
        .join(", ")}. Alignment on ${datasetName}: ${KERNELS.map(
        ({ kind, name }) => `${name} ${alignments[kind].toFixed(3)}`,
      ).join(", ")}.`}
      draw={draw}
      className="h-full"
    >
      {({ width, height }) => {
        const layout = kernelLayout(width, height);
        const { wide, matrices: boxes, scatter, scale } = layout;
        const [first, last] = boxes;
        return (
          <>
            <div
              role="application"
              tabIndex={0}
              aria-roledescription="kernel matrix"
              aria-label={`Kernel similarity matrices, ${n} by ${n}. Arrow keys move, Home and End jump along the row, Enter or Space selects the pair.`}
              onKeyDown={onKeyDown}
              onBlur={() => onPreview(null)}
              onMouseMove={(event) => onPreview(cellAt(layout, n, ...at(event, first.left, first.top)))}
              onMouseLeave={() => onPreview(null)}
              onClick={(event) => {
                const cell = cellAt(layout, n, ...at(event, first.left, first.top));
                if (!cell) return;
                setAnchor(null);
                onSelect(cell);
              }}
              className="absolute cursor-crosshair outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
              style={{
                left: first.left,
                top: first.top,
                width: last.left + last.side - first.left,
                height: last.top + last.side - first.top,
              }}
            >
              <div data-lab-visual="kernel-matrix" className="h-full" />
            </div>

            <div aria-hidden="true">
              {KERNELS.map(({ kind, name }, index) => (
                <p
                  key={kind}
                  className={`${plotLabel} ${kind === measured ? "!text-text-primary" : ""}`}
                  style={{ left: boxes[index].left, top: boxes[index].top - 21 }}
                >
                  {name} {wide && "· alignment "}
                  {alignments[kind].toFixed(3)}
                </p>
              ))}

              <ul className={`${plotLabel} flex gap-3`} style={{ left: scatter.left, top: scatter.top - 21 }}>
                <li className="flex items-center gap-1.5">
                  <svg width="10" height="10"><circle cx="5" cy="5" r="4.5" fill={labPalette.categoryA} /></svg>
                  Class 0
                </li>
                <li className="flex items-center gap-1.5">
                  <svg width="10" height="10"><path d="M5 0 10 9H0Z" fill={labPalette.categoryB} /></svg>
                  Class 1
                </li>
              </ul>
              {/* Mouse and touch only; the Point A and Point B menus do the same by keyboard. */}
              <div
                data-lab-visual="dataset"
                className="absolute cursor-crosshair"
                style={{ left: scatter.left, top: scatter.top, width: scatter.side, height: scatter.side }}
                onMouseMove={(event) => {
                  const point = pointAt(layout, dataset, ...at(event, scatter.left, scatter.top));
                  onPreview(point === null ? null : [anchor ?? point, point]);
                }}
                onMouseLeave={() => onPreview(null)}
                onClick={(event) => {
                  const point = pointAt(layout, dataset, ...at(event, scatter.left, scatter.top));
                  if (point === null) return;
                  onSelect([anchor ?? point, point]);
                  setAnchor(anchor === null ? point : null);
                }}
              />

              {wide ? (
                <div
                  className="absolute font-mono text-[11px] leading-4 text-text-secondary"
                  style={{ left: scale.left, top: scale.top, width: scale.width }}
                >
                  <p className="text-text-primary">
                    A = {a + 1}, B = {b + 1} · {classes}
                  </p>
                  <div className="mt-4">
                    <ScaleMark {...similarity[0]} />
                    <div className="h-2" style={{ background: MAGMA_CSS_GRADIENT }} />
                    <ScaleMark {...similarity[1]} below />
                  </div>
                  <p className="mt-4 flex justify-between">
                    <span>0 unlike</span>
                    <span>Similarity</span>
                    <span>1 alike</span>
                  </p>
                </div>
              ) : (
                <div
                  className="absolute flex items-center gap-2 font-mono text-[11px] leading-4 text-text-secondary"
                  style={{ left: scale.left, top: scale.top, width: scale.width }}
                >
                  <span>0</span>
                  <span className="h-2 flex-1" style={{ background: MAGMA_CSS_GRADIENT }} />
                  <span>1</span>
                  <span>alike</span>
                </div>
              )}
            </div>
          </>
        );
      }}
    </LabStage>
  );
}

/** One kernel's value for the pair, pointing at its place on the colour scale. */
function ScaleMark({ name, value, below = false }: { name: string; value: number; below?: boolean }) {
  const percent = Math.min(1, value) * 100;
  return (
    <div className={`relative flex h-7 ${below ? "items-end" : "items-start"}`}>
      {/* Shifting by its own share keeps the text inside the scale at both ends. */}
      <span className="relative text-text-primary" style={{ left: `${percent}%`, transform: `translateX(-${percent}%)` }}>
        {name} {value.toFixed(3)}
      </span>
      <span
        className={`absolute h-2 w-0.5 -translate-x-1/2 bg-text-primary ${below ? "top-0.5" : "bottom-0.5"}`}
        style={{ left: `${percent}%` }}
      />
    </div>
  );
}
