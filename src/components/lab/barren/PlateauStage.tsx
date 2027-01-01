import { useMemo, useSyncExternalStore, type CSSProperties } from "react";
import {
  fillGradientHistogram,
  shareNearZero,
  type CostScope,
  type GradientDistribution,
  type GradientVariancePoint,
} from "../../../lib/qml/barrenPlateau.ts";
import { Readout } from "../controls/Readout.tsx";
import LabStage from "../stage/LabStage.tsx";
import type { StageClock } from "../stage/stageClock.ts";
import {
  createPlateauPainter,
  GRADIENT_BINS,
  GRADIENT_RANGE,
  MAX_QUBITS,
  plateauLayout,
  SCOPE_COLORS,
} from "./plateauPlot.ts";

/** Gradients this close to zero count as lost signal in the readout. */
const NEAR_ZERO = 0.05;

/** Whole qubits shown by the clock; re-renders once per qubit while playing. */
export function useQubits(clock: StageClock): number {
  const getQubits = () => clock.getSnapshot().stepIndex + 1;
  return useSyncExternalStore(clock.subscribe, getQubits, getQubits);
}

export interface PlateauData {
  scope: CostScope;
  depth: number;
  distributions: GradientDistribution[];
  trends: Record<CostScope, GradientVariancePoint[]>;
}

interface PlateauProps {
  data: PlateauData;
  clock: StageClock;
}

const plotLabel = "absolute whitespace-nowrap font-mono text-[11px] leading-4 text-text-secondary";

function TallestBin({ data, clock }: PlateauProps) {
  const { values } = data.distributions[useQubits(clock) - 1];
  const tallest = useMemo(
    () => fillGradientHistogram(new Uint32Array(GRADIENT_BINS), GRADIENT_RANGE, values),
    [values],
  );
  return <>Tallest bin {tallest}</>;
}

function SourceTitle({ data, clock }: PlateauProps) {
  const { source } = data.distributions[useQubits(clock) - 1];
  return <>{source === "computed" ? "Computed gradients" : "Modeled gradients"}</>;
}

/** The signature figure: gradients collapse onto zero as the circuit widens. */
export function PlateauStage({ data, clock, settledQubits }: PlateauProps & { settledQubits: number }) {
  const { scope, depth, distributions, trends } = data;
  const draw = useMemo(
    () => createPlateauPainter(distributions, trends, scope, clock),
    [distributions, trends, scope, clock],
  );
  const { values } = distributions[settledQubits - 1];
  const { variance, source } = trends[scope][settledQubits - 1];
  const origin =
    source === "computed"
      ? "Computed from simulated random circuits."
      : "Illustrative scaling model, not computed from circuits.";

  return (
    <LabStage
      label="Gradient histogram and variance by circuit width"
      description={`${settledQubits} ${settledQubits === 1 ? "qubit" : "qubits"}, depth ${depth}, ${scope} cost: ${source === "computed" ? "computed" : "modeled"} gradient variance ${variance.toExponential(2)}. ${Math.round(shareNearZero(values, NEAR_ZERO) * 100)}% of ${values.length} sampled gradients are within ${NEAR_ZERO} of zero. ${origin}`}
      draw={draw}
      clock={clock}
      className="h-full"
    >
      {({ width, height }) => {
        const { gradients, trend, histogram, variance: plot } = plateauLayout(width, height);
        const axisTop = histogram.top + histogram.height + 4;
        const trendAxisTop = plot.top + plot.height + 4;
        const box = (panel: CSSProperties) => ({ ...panel, position: "absolute" as const });
        return (
          <div aria-hidden="true">
            <p className="absolute left-4 right-4 top-3 text-[12px] leading-4 text-text-primary max-md:text-[11px]">
              Filled: computed from simulated circuits. Hollow: illustrative scaling model, not fitted to them.
            </p>
            {/* The guided task outlines these; it needs them in normal flow. */}
            <div style={box(gradients)}><div data-lab-visual="gradient-samples" className="h-full" /></div>
            <div style={box(trend)}><div data-lab-visual="variance-trend" className="h-full" /></div>

            <span className={plotLabel} style={{ left: gradients.left, top: gradients.top }}><SourceTitle data={data} clock={clock} /></span>
            <span className={`${plotLabel} -translate-x-full`} style={{ left: gradients.left + gradients.width, top: gradients.top }}>
              <TallestBin data={data} clock={clock} />
            </span>
            <span className={plotLabel} style={{ left: histogram.left, top: axisTop }}>≤ −{GRADIENT_RANGE}</span>
            <span className={`${plotLabel} -translate-x-1/2`} style={{ left: histogram.left + histogram.width / 2, top: axisTop }}>0</span>
            <span className={`${plotLabel} -translate-x-full`} style={{ left: histogram.left + histogram.width, top: axisTop }}>≥ {GRADIENT_RANGE}</span>

            <span className={plotLabel} style={{ left: trend.left, top: trend.top }}>Variance, log</span>
            <span className={`${plotLabel} flex -translate-x-full items-center gap-1.5`} style={{ left: trend.left + trend.width, top: trend.top }}>
              <svg width="10" height="10"><circle cx="5" cy="5" r="3.5" fill="none" stroke={SCOPE_COLORS.global} strokeWidth="1.5" /></svg>
              Global
              <svg width="10" height="10" className="ml-1.5"><path d="M5 1.5 9 8.5H1Z" fill="none" stroke={SCOPE_COLORS.local} strokeWidth="1.5" /></svg>
              Local
            </span>
            {["1", "1e-3", "1e-6"].map((tick, index) => (
              <span
                key={tick}
                className={`${plotLabel} -translate-x-full -translate-y-1/2`}
                style={{ left: plot.left - 6, top: plot.top + (index / 2) * plot.height }}
              >
                {tick}
              </span>
            ))}
            <span className={`${plotLabel} -translate-x-1/2`} style={{ left: plot.left, top: trendAxisTop }}>1</span>
            <span className={`${plotLabel} -translate-x-1/2`} style={{ left: plot.left + plot.width / 2, top: trendAxisTop }}>Qubits</span>
            <span className={`${plotLabel} -translate-x-1/2`} style={{ left: plot.left + plot.width, top: trendAxisTop }}>{MAX_QUBITS}</span>
          </div>
        );
      }}
    </LabStage>
  );
}

/** Numbers under the stage. The stage announces them, so these stay silent. */
export function PlateauReadouts({ data, clock }: PlateauProps) {
  const qubits = useQubits(clock);
  const { variance } = data.trends[data.scope][qubits - 1];
  const near = `${Math.round(shareNearZero(data.distributions[qubits - 1].values, NEAR_ZERO) * 100)}%`;
  return (
    <>
      <Readout live={false} label="Qubits" value={String(qubits)} unit={`/ ${MAX_QUBITS}`} valueText={`${qubits} of ${MAX_QUBITS}`} />
      <Readout live={false} label="Variance" value={variance.toExponential(2)} />
      <Readout live={false} label="Std dev" value={Math.sqrt(variance).toExponential(2)} />
      <Readout live={false} label={`Within ±${NEAR_ZERO}`} value={near} valueText={`${near} of samples within ${NEAR_ZERO} of zero`} />
    </>
  );
}
