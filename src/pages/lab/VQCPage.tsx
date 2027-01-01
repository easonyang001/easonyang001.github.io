import { useDeferredValue, useMemo, useState } from "react";
import LabNarrative, { VQC_NARRATIVE, type NarrativeConfig } from "../../components/LabNarrative.tsx";
import LabShell from "../../components/lab/LabShell.tsx";
import { secondaryButton } from "../../components/lab/annealing/PlaybackControls.tsx";
import { useSettledStep } from "../../components/lab/annealing/useAnnealingStep.ts";
import { LabSegmented } from "../../components/lab/controls/LabSegmented.tsx";
import { LabSlider } from "../../components/lab/controls/LabSlider.tsx";
import type { StageClock } from "../../components/lab/stage/stageClock.ts";
import { useStageClockController } from "../../components/lab/stage/useStageClock.ts";
import DecisionBoundary, { TrainingReadouts } from "../../components/qml/DecisionBoundary.tsx";
import TrainingControls from "../../components/qml/TrainingControls.tsx";
import { DATASETS } from "../../lib/qml/datasets.ts";
import { trainTrajectory, type TrainingTrajectory } from "../../lib/qml/trajectory.ts";

/** Playback speed; one epoch is one step of the clock. */
const EPOCH_MS = 100;

// The shell's next step follows labPath, so the narrative needs no link of its own.
const NARRATIVE: NarrativeConfig = {
  ...VQC_NARRATIVE,
  mission: VQC_NARRATIVE.mission && {
    ...VQC_NARRATIVE.mission,
    conclusion: { ...VQC_NARRATIVE.mission.conclusion, nextLab: undefined, nextLabHref: undefined },
  },
};

const DATASET_OPTIONS = DATASETS.map((item) => ({ value: item.slug, label: item.name }));
const LAYER_OPTIONS = ["1", "2", "3", "4"].map((value) => ({ value, label: value }));

interface Settings {
  datasetSlug: string;
  layers: number;
  learningRate: number;
  epochs: number;
  seed: number;
}

/** The mission reads the epoch on screen, and waits while training plays. */
function GuidedTask({ settings, trajectory, clock }: { settings: Settings; trajectory: TrainingTrajectory; clock: StageClock }) {
  const { losses, accuracies } = trajectory;
  const epoch = useSettledStep(clock, losses.length - 1);
  const { datasetSlug, layers, learningRate } = settings;
  const ctx = useMemo(
    () => ({
      epoch,
      loss: losses[epoch],
      initialLoss: losses[0],
      accuracy: accuracies[epoch],
      layers,
      learningRate,
      datasetSlug,
    }),
    [epoch, losses, accuracies, layers, learningRate, datasetSlug],
  );
  return <LabNarrative config={NARRATIVE} ctx={ctx} />;
}

export default function VQCPage() {
  const [settings, setSettings] = useState<Settings>({
    datasetSlug: DATASETS[0].slug,
    layers: 2,
    learningRate: 0.2,
    epochs: 80,
    seed: 42,
  });
  // A long, deep run takes longer than a frame, so the controls go first.
  const shown = useDeferredValue(settings);
  const info = DATASETS.find((item) => item.slug === shown.datasetSlug) ?? DATASETS[0];
  const dataset = useMemo(() => info.generate(), [info]);
  const { layers, learningRate, epochs, seed } = shown;
  const trajectory = useMemo(
    () => trainTrajectory({ dataset, layers, learningRate, epochs, seed }),
    [dataset, layers, learningRate, epochs, seed],
  );
  const { clock, reducedMotion } = useStageClockController({ duration: epochs * EPOCH_MS, stepMs: EPOCH_MS });

  /** A new setting is a new model, so it starts untrained. Without motion the result shows at once. */
  const change = (next: Partial<Settings>) => {
    setSettings((current) => ({ ...current, ...next }));
    if (reducedMotion) clock.finish();
    else clock.reset();
  };

  return (
    <LabShell
      slug="vqc"
      modelLabel="2-qubit circuit, simulated classically in your browser without noise."
      seoDescription="Train a 2-qubit variational quantum classifier with the parameter-shift rule and watch the decision boundary form epoch by epoch."
      description="Each point's two coordinates become rotation angles, and training turns the circuit's own angles until the classes separate. Train it, then drag the timeline back to any epoch."
      stage={
        <DecisionBoundary
          trajectory={trajectory}
          clock={clock}
          datasetName={info.name}
          dataset={dataset}
          layers={layers}
          epochMs={EPOCH_MS}
        />
      }
      readouts={<TrainingReadouts trajectory={trajectory} clock={clock} />}
      controls={
        <>
          <TrainingControls clock={clock} epochs={epochs} epochMs={EPOCH_MS} reducedMotion={reducedMotion} />
          <div data-lab-control="dataset">
            <LabSegmented
              label="Dataset"
              options={DATASET_OPTIONS}
              value={settings.datasetSlug}
              onChange={(datasetSlug) => change({ datasetSlug })}
            />
          </div>
          <div data-lab-control="layers">
            <LabSegmented
              label="Layers"
              options={LAYER_OPTIONS}
              value={String(settings.layers)}
              onChange={(value) => change({ layers: Number(value) })}
            />
            <p className="mt-2 text-small text-text-secondary">Each layer adds two trainable angles and a CNOT.</p>
          </div>
          <div data-lab-control="learning-rate">
            <LabSlider
              label="Learning rate"
              value={settings.learningRate}
              min={0.05}
              max={1}
              step={0.01}
              onChange={(value) => change({ learningRate: value })}
              format={(value) => value.toFixed(2)}
            />
          </div>
          {/* A longer run starts with the same epochs, so the timeline keeps its place. */}
          <LabSlider
            label="Epochs"
            value={settings.epochs}
            min={10}
            max={200}
            onChange={(value) => setSettings((current) => ({ ...current, epochs: value }))}
          />
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor="vqc-seed" className="mb-2 block font-mono text-mono-label uppercase text-text-secondary">
                Seed
              </label>
              <input
                id="vqc-seed"
                type="number"
                value={settings.seed}
                onChange={(event) => change({ seed: Number(event.target.value) || 0 })}
                className="min-h-11 w-full rounded-md border border-border-strong bg-surface px-3 text-body text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
              />
            </div>
            <button type="button" onClick={() => change({ seed: settings.seed + 1 })} className={secondaryButton}>
              New Seed
            </button>
          </div>
        </>
      }
    >
      <GuidedTask settings={shown} trajectory={trajectory} clock={clock} />
    </LabShell>
  );
}
