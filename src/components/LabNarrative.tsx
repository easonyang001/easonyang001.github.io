import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { useThrottledValue } from "./lab/controls/useThrottledValue.ts";
import { saveLabStep } from "../lib/lab/progress.ts";
import type { Insight, MissionConfig, MissionStep, NarrativeConfig, NarrativeHook } from "../data/labNarratives/index.ts";

// The Lab pages import their narrative from here.
export * from "../data/labNarratives/index.ts";

const ANNOUNCE_INTERVAL_MS = 1000;

type LabMode = "guided" | "explore" | "research";

interface LabNarrativeProps {
  config: NarrativeConfig;
  ctx: Record<string, unknown>;
  position?: "above" | "below";
  /** For pages without a LabStage, which otherwise speaks the tool's state. */
  announceState?: boolean;
  children?: ReactNode;
}

const TAG_STYLES: Record<Insight["tag"], { bg: string; text: string; label: string }> = {
  discovery: { bg: "bg-accent-subtle", text: "text-accent-hover", label: "Discovery" },
  warning: { bg: "bg-[rgba(234,88,12,0.12)]", text: "text-[#EA580C]", label: "Watch out" },
  tip: { bg: "bg-[rgba(139,92,246,0.12)]", text: "text-accent-hover", label: "Tip" },
  milestone: { bg: "bg-accent-subtle", text: "text-accent-hover", label: "Milestone" },
};

const MODE_LABELS: Record<LabMode, string> = {
  guided: "Guided",
  explore: "Free explore",
  research: "Research",
};

function InsightPanel({ insight }: { insight: Insight }) {
  const [visible, setVisible] = useState(false);
  const style = TAG_STYLES[insight.tag];

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 40);
    return () => window.clearTimeout(timer);
  }, [insight.id]);

  return (
    <div
      className={`rounded-panel border border-border p-4 transition-all duration-300 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2 py-0.5 font-mono text-mono-label uppercase ${style.bg} ${style.text}`}>
          {style.label}
        </span>
        <span className="text-small font-medium text-text-primary">{insight.headline}</span>
      </div>
      <p className="text-small text-text-secondary">{insight.body}</p>
    </div>
  );
}

function ModeSwitch({
  mode,
  onModeChange,
}: {
  mode: LabMode;
  onModeChange: (mode: LabMode) => void;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="font-mono text-mono-label uppercase text-text-muted">Learning mode</p>
      <div className="flex rounded-md border border-border bg-readout-bg p-1" role="tablist" aria-label="Lab learning mode">
        {(Object.keys(MODE_LABELS) as LabMode[]).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => onModeChange(value)}
            className={`relative z-0 min-h-11 rounded px-3 py-1.5 text-small font-medium transition-colors duration-150 ${
              mode === value ? "text-text-primary" : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {mode === value && (
              <motion.span
                layoutId="lab-mode-switch-pill"
                className="absolute inset-0 -z-10 rounded bg-accent-strong"
                transition={prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 34 }}
              />
            )}
            {MODE_LABELS[value]}
          </button>
        ))}
      </div>
    </div>
  );
}

function BriefingCard({
  config,
  onBegin,
  onExplore,
}: {
  config: NarrativeConfig;
  onBegin: () => void;
  onExplore: () => void;
}) {
  const mission = config.mission;

  return (
    <div className="mb-8 rounded-panel border border-accent/40 bg-accent-subtle p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-accent-strong px-2 py-0.5 font-mono text-mono-label uppercase text-text-primary">
          Mission briefing
        </span>
        {mission && (
          <span className="font-mono text-mono-label uppercase text-text-muted">
            {mission.difficulty} / {mission.estimatedMinutes} min
          </span>
        )}
      </div>
      <h2 className="text-h4 text-text-primary">{mission?.title ?? config.hook.question}</h2>
      <p className="mt-3 text-body text-text-secondary">{config.hook.analogy}</p>
      <p className="mt-3 text-small text-text-secondary">{config.hook.invitation}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          onClick={onBegin}
          className="min-h-11 rounded-md bg-accent-strong px-4 py-2 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85"
        >
          Begin experiment
        </button>
        <button
          onClick={onExplore}
          className="min-h-11 rounded-md border border-border px-4 py-2 text-small font-medium text-text-secondary transition-colors duration-150 hover:border-border-strong hover:text-text-primary"
        >
          Open free explore
        </button>
      </div>
    </div>
  );
}

function MissionBar({
  step,
  stepIndex,
  totalSteps,
  complete,
  onHint,
  onNext,
  onRestart,
}: {
  step: MissionStep;
  stepIndex: number;
  totalSteps: number;
  complete: boolean;
  onHint: () => void;
  onNext: () => void;
  onRestart: () => void;
}) {
  return (
    <div className="sticky top-4 z-20 mb-6 rounded-panel border border-border bg-background p-4" aria-label="Mission progress">
      <div className="mb-4 h-1 overflow-hidden bg-border" aria-hidden="true">
        <div
          className="h-full bg-accent transition-[width] duration-300"
          style={{ width: `${((stepIndex + Number(complete)) / totalSteps) * 100}%` }}
        />
      </div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-mono-label uppercase text-text-muted">
            Step {stepIndex + 1} / {totalSteps}
          </p>
          <p className="mt-1 text-body font-medium text-text-primary">{step.title}</p>
          <p className="mt-1 text-small text-text-secondary">{step.instruction}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span
            className={`rounded-md px-2 py-1 font-mono text-mono-label uppercase ${
              complete ? "bg-accent-subtle text-accent-hover" : "bg-readout-bg text-text-muted"
            }`}
          >
            {complete ? "Evidence matched" : "Active"}
          </span>
          {step.hint && (
            <button
              onClick={onHint}
              className="min-h-11 rounded-md border border-border px-3 py-1.5 text-small text-text-secondary hover:border-border-strong hover:text-text-primary"
            >
              Hint
            </button>
          )}
          <button
            onClick={onRestart}
            className="min-h-11 rounded-md border border-border px-3 py-1.5 text-small text-text-secondary hover:border-border-strong hover:text-text-primary"
          >
            Restart
          </button>
          <button
            onClick={onNext}
            disabled={!complete}
            className="min-h-11 rounded-md bg-accent-strong px-3 py-1.5 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

function PredictionPrompt({
  step,
  selected,
  onSelect,
}: {
  step: MissionStep;
  selected: string | null;
  onSelect: (value: string) => void;
}) {
  if (!step.prediction) return null;

  return (
    <div className="mb-6 rounded-panel border border-border bg-surface p-4">
      <p className="font-mono text-mono-label uppercase text-text-muted">Prediction</p>
      <p className="mt-1 text-small font-medium text-text-primary">{step.prediction.prompt}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {step.prediction.options.map((option) => (
          <button
            key={option.id}
            onClick={() => onSelect(option.id)}
            className={`min-h-11 rounded-md border px-3 py-2 text-left text-small transition-colors duration-150 ${
              selected === option.id
                ? "border-accent bg-accent-subtle text-text-primary"
                : "border-border text-text-secondary hover:border-border-strong hover:text-text-primary"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function LiveInterpretation({
  insight,
  observation,
  missionStep,
  missionComplete,
  baseline,
}: {
  insight: Insight | null;
  observation: string | null;
  missionStep?: MissionStep;
  missionComplete?: boolean;
  baseline?: string | null;
}) {
  return (
    <div className="mb-8 rounded-panel border border-border bg-surface p-4">
      <p className="font-mono text-mono-label uppercase text-text-muted">Live interpretation</p>
      {missionStep && (
        <p className="mt-2 text-small text-text-secondary">
          {missionComplete ? missionStep.successMessage : missionStep.explanation}
        </p>
      )}
      {insight && <div className="mt-3"><InsightPanel key={insight.id} insight={insight} /></div>}
      {observation && <ObservationStrip text={observation} />}
      {baseline && observation && baseline !== observation && (
        <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          <div>
            <p className="font-mono text-mono-label uppercase text-text-muted">Before</p>
            <p className="mt-1 text-small text-text-secondary">{baseline}</p>
          </div>
          <div>
            <p className="font-mono text-mono-label uppercase text-accent">After</p>
            <p className="mt-1 text-small text-text-primary">{observation}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function DefinitionsCard({ definitions }: { definitions: NonNullable<NarrativeConfig["definitions"]> }) {
  return (
    <div className="mb-8 border-y border-border py-4">
      <p className="font-mono text-mono-label uppercase text-text-muted">Definitions on demand</p>
      <div className="mt-3 divide-y divide-border">
        {definitions.map((item) => (
          <details key={item.term} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 text-small font-medium text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
              {item.term}
              <span className="text-text-muted" aria-hidden="true">+</span>
            </summary>
            <p className="-mt-1 max-w-3xl pb-3 text-small text-text-secondary">{item.meaning}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

function ResearchNotes({ notes }: { notes: string[] }) {
  return (
    <div className="mb-8 border-y border-border py-4">
      <p className="font-mono text-mono-label uppercase text-text-muted">Research notes</p>
      <ul className="mt-3 space-y-2">
        {notes.map((note) => <li key={note} className="text-small text-text-secondary">{note}</li>)}
      </ul>
    </div>
  );
}

function ModelScopeCard({ text }: { text: string }) {
  return (
    <div className="mb-8 rounded-panel border border-border bg-readout-bg p-4">
      <p className="font-mono text-mono-label uppercase text-text-muted">Model scope</p>
      <p className="mt-1 text-small text-text-secondary">{text}</p>
    </div>
  );
}

function ConclusionCard({
  mission,
  ctx,
  onRestart,
}: {
  mission: MissionConfig;
  ctx: Record<string, unknown>;
  onRestart: () => void;
}) {
  return (
    <div className="mb-8 rounded-panel border border-accent/40 bg-accent-subtle p-5">
      <p className="font-mono text-mono-label uppercase text-accent-hover">You discovered</p>
      <h2 className="mt-2 text-h4 text-text-primary">{mission.conclusion.takeaway}</h2>
      <p className="mt-3 text-small text-text-secondary">{mission.conclusion.evidence(ctx)}</p>
      {mission.conclusion.equation && (
        <p className="mt-4 rounded-md border border-border bg-background px-3 py-2 font-mono text-small text-text-primary">
          {mission.conclusion.equation}
        </p>
      )}
      {mission.conclusion.nextLab && (
        mission.conclusion.nextLabHref ? (
          <Link className="mt-4 inline-flex min-h-11 items-center text-small font-medium text-accent-hover hover:text-text-primary" to={mission.conclusion.nextLabHref}>
            {mission.conclusion.nextLab}
          </Link>
        ) : <p className="mt-3 text-small text-text-secondary">{mission.conclusion.nextLab}</p>
      )}
      <button
        onClick={onRestart}
        className="mt-5 min-h-11 rounded-md border border-border px-4 py-2 text-small font-medium text-text-secondary transition-colors duration-150 hover:border-border-strong hover:text-text-primary"
      >
        Restart mission
      </button>
    </div>
  );
}

function ObservationStrip({ text }: { text: string }) {
  const [displayed, setDisplayed] = useState(text);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (text === displayed) return;
    setFading(true);
    const timer = window.setTimeout(() => {
      setDisplayed(text);
      setFading(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [displayed, text]);

  return (
    <p className={`mt-3 text-small text-text-secondary transition-opacity duration-200 ${fading ? "opacity-0" : "opacity-100"}`}>
      <span className="mr-1.5 font-mono text-mono-label uppercase text-text-muted">Now</span>
      {displayed}
    </p>
  );
}

function HookCard({
  hook,
  collapsed,
  onToggle,
}: {
  hook: NarrativeHook;
  collapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="mb-8 rounded-panel border border-border bg-surface">
      <button onClick={onToggle} className="flex w-full items-start justify-between gap-4 p-5 text-left">
        <div className="min-w-0 flex-1">
          <p className="mb-1 font-mono text-mono-label uppercase text-text-muted">What's happening here</p>
          <p className="text-body font-medium text-text-primary">{hook.analogy}</p>
          {!collapsed && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-0.5 font-mono text-mono-label uppercase text-text-muted">Question</p>
                <p className="text-small text-text-secondary">{hook.question}</p>
              </div>
              <div>
                <p className="mb-0.5 font-mono text-mono-label uppercase text-text-muted">Try this</p>
                <p className="text-small text-text-secondary">{hook.invitation}</p>
              </div>
            </div>
          )}
        </div>
        <span className="mt-0.5 shrink-0 font-mono text-mono-label text-text-muted">{collapsed ? "Open" : "Hide"}</span>
      </button>
    </div>
  );
}

export default function LabNarrative({
  config,
  ctx,
  position = "above",
  announceState = false,
  children,
}: LabNarrativeProps) {
  const [hookCollapsed, setHookCollapsed] = useState(false);
  const [mode, setMode] = useState<LabMode>("guided");
  const [started, setStarted] = useState(!config.mission);
  const [stepIndex, setStepIndex] = useState(0);
  const [hintVisible, setHintVisible] = useState(false);
  const [prediction, setPrediction] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [baseline, setBaseline] = useState<string | null>(null);
  const topInsight = useMemo(
    () =>
      config.insights
        .filter((insight) => insight.condition(ctx))
        .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0] ?? null,
    [config, ctx]
  );
  const observation = config.observe?.(ctx) ?? null;
  const mission = config.mission;
  const currentStep = mission?.steps[stepIndex] ?? null;
  const missionComplete = Boolean(currentStep?.completion(ctx));
  const isLastStep = Boolean(mission && stepIndex >= mission.steps.length);

  useEffect(() => {
    if (!config.labSlug || !mission) return;
    const stored = window.localStorage.getItem(`mrama.lab.${config.labSlug}.progress`);
    if (!stored) return;
    try {
      const progress = JSON.parse(stored) as { stepIndex?: number; completed?: boolean };
      setCompleted(Boolean(progress.completed));
      if (typeof progress.stepIndex === "number") {
        setStepIndex(Math.min(Math.max(0, progress.stepIndex), mission.steps.length));
      }
    } catch {
      window.localStorage.removeItem(`mrama.lab.${config.labSlug}.progress`);
    }
  }, [config.labSlug, mission]);

  useEffect(() => {
    if (!config.labSlug || !mission || !isLastStep) return;
    window.localStorage.setItem(
      `mrama.lab.${config.labSlug}.progress`,
      JSON.stringify({ stepIndex: mission.steps.length, completed: true })
    );
    setCompleted(true);
  }, [config.labSlug, isLastStep, mission]);

  useEffect(() => {
    if (!config.labSlug || !mission || !started) return;
    saveLabStep(config.labSlug, stepIndex, isLastStep);
  }, [config.labSlug, isLastStep, mission, started, stepIndex]);

  useEffect(() => {
    if (!config.labSlug) return;
    window.dispatchEvent(new CustomEvent("mrama:lab-learning", {
      detail: { lab: config.labSlug, mode, step: currentStep?.id ?? null, complete: isLastStep },
    }));
  }, [config.labSlug, currentStep?.id, isLastStep, mode]);

  const inMission = mode === "guided" && started && mission;
  const stepMessage = !inMission
    ? ""
    : currentStep
      ? `Step ${stepIndex + 1} of ${mission.steps.length}: ${currentStep.title}. ${currentStep.instruction}`
      : `Mission complete. ${mission.conclusion.takeaway}`;
  const evidenceMessage = inMission && currentStep && missionComplete ? `Evidence matched. ${currentStep.successMessage}` : "";
  const stateMessage = useThrottledValue(
    announceState ? (config.screenReaderSummary?.(ctx) ?? observation ?? "") : "",
    ANNOUNCE_INTERVAL_MS
  );

  const restartMission = () => {
    setStarted(true);
    setMode("guided");
    setStepIndex(0);
    setHintVisible(false);
    setPrediction(null);
    setBaseline(config.observe?.(ctx) ?? null);
  };

  const advanceMission = () => {
    if (!missionComplete || !mission) return;
    setStepIndex((value) => Math.min(value + 1, mission.steps.length));
    setHintVisible(false);
    setPrediction(null);
  };

  const narrativeShell = mission ? (
    <>
      {mode === "guided" && started && currentStep && (
        <style>
          {`
            [data-lab-control="${currentStep.focusControl ?? ""}"],
            [data-lab-visual="${currentStep.focusVisual ?? ""}"] {
              position: relative;
              outline: 2px solid #8B5CF6;
              outline-offset: 6px;
            }
          `}
        </style>
      )}
      <ModeSwitch
        mode={mode}
        onModeChange={(nextMode) => {
          setMode(nextMode);
          if (nextMode !== "guided") setStarted(true);
        }}
      />
      {mode === "guided" && !started && (
        <BriefingCard
          config={config}
          onBegin={() => {
            setBaseline(observation);
            setStarted(true);
          }}
          onExplore={() => {
            setMode("explore");
            setStarted(true);
          }}
        />
      )}
      {mode === "guided" && started && currentStep && (
        <>
          <MissionBar
            step={currentStep}
            stepIndex={stepIndex}
            totalSteps={mission.steps.length}
            complete={missionComplete}
            onHint={() => setHintVisible((value) => !value)}
            onNext={advanceMission}
            onRestart={restartMission}
          />
          {hintVisible && currentStep.hint && (
            <div className="mb-6 rounded-panel border border-border bg-readout-bg p-4 text-small text-text-secondary">
              {currentStep.hint}
            </div>
          )}
          {currentStep.question && (
            <div className="mb-6 rounded-panel border border-border bg-surface p-4">
              <p className="font-mono text-mono-label uppercase text-text-muted">Question</p>
              <p className="mt-1 text-small text-text-secondary">{currentStep.question}</p>
            </div>
          )}
          <PredictionPrompt step={currentStep} selected={prediction} onSelect={setPrediction} />
          <LiveInterpretation
            insight={topInsight}
            observation={observation}
            missionStep={currentStep}
            missionComplete={missionComplete}
            baseline={baseline}
          />
        </>
      )}
      {mode === "guided" && started && isLastStep && (
        <ConclusionCard mission={mission} ctx={ctx} onRestart={restartMission} />
      )}
      {mode !== "guided" && (
        <>
          <HookCard
            hook={config.hook}
            collapsed={hookCollapsed}
            onToggle={() => setHookCollapsed((value) => !value)}
          />
          <LiveInterpretation insight={topInsight} observation={observation} />
          {mode === "research" && config.modelScope && <ModelScopeCard text={config.modelScope} />}
          {mode === "research" && config.researchNotes && <ResearchNotes notes={config.researchNotes} />}
        </>
      )}
      {config.definitions && <DefinitionsCard definitions={config.definitions} />}
      {completed && mode === "guided" && (
        <p className="mb-6 font-mono text-mono-label uppercase text-accent">Mission previously completed</p>
      )}
    </>
  ) : null;

  const narrative = (
    <>
      {narrativeShell ?? (
        <>
          <HookCard
            hook={config.hook}
            collapsed={hookCollapsed}
            onToggle={() => setHookCollapsed((value) => !value)}
          />
          {(topInsight || observation) && (
            <div className="mb-8 space-y-3">
              {topInsight && <InsightPanel key={topInsight.id} insight={topInsight} />}
              {observation && <ObservationStrip text={observation} />}
            </div>
          )}
          {config.modelScope && <ModelScopeCard text={config.modelScope} />}
        </>
      )}
    </>
  );

  return (
    <>
      {/* Not atomic: only the line that changed is spoken. */}
      <div className="sr-only" aria-live="polite">
        <p>{stepMessage}</p>
        <p>{evidenceMessage}</p>
        {announceState && <p>{stateMessage}</p>}
      </div>
      {position === "above" && narrative}
      {children}
      {position === "below" && narrative}
    </>
  );
}
