import { ArrowRight, Cpu, PlayCircle, RotateCcw, ScanSearch, Shield, Sparkles, ToggleLeft, Waves } from "lucide-react";
import { Link } from "react-router-dom";
import { getBellMissionStep, getMissionStep } from "../mission.ts";
import { bellTotalShots } from "../simulation.ts";
import { GLOSSARY, STATION_GUIDES } from "../stations.ts";
import type { NearestStation, WorldState } from "../types.ts";
import { MiniStat, ToolButton } from "./controls.tsx";

export function StatusPanel({
  state,
  nearest,
  enteredLab,
  onToggleOverview,
  onReset,
  onEnterLab,
  onGoToConsole,
  onGoToQpu,
  onOpenQpu,
  onCloseQpu,
  onSystemTest,
  onRunCalibration,
  onRunBell,
  onRunSystemDiagnostics,
  onAbortAllJobs,
  onIsolateCh02,
  onEnterSafeMode,
  onToggleWhy,
  onNudgeCalibration,
  onLockCalibration,
  onAdjustOptical,
  onLockOptical,
  onCycleTutorialMode,
  onCycleCameraMode,
  onRunShots,
  onBeginBellTask,
  onMarkBellHadamard,
  onMarkBellCnot,
  onVerifyBellControl,
  onInspectBellQpu,
  onQueueBellExperiment,
  onAdvanceBellQuiz,
  onAnswerBellQuiz,
}: {
  state: WorldState;
  nearest: NearestStation;
  enteredLab: boolean;
  onToggleOverview: () => void;
  onReset: () => void;
  onEnterLab: () => void;
  onGoToConsole: () => void;
  onGoToQpu: () => void;
  onOpenQpu: () => void;
  onCloseQpu: () => void;
  onSystemTest: () => void;
  onRunCalibration: () => void;
  onRunBell: () => void;
  onRunSystemDiagnostics: () => void;
  onAbortAllJobs: () => void;
  onIsolateCh02: () => void;
  onEnterSafeMode: () => void;
  onToggleWhy: () => void;
  onNudgeCalibration: (delta: number) => void;
  onLockCalibration: () => void;
  onAdjustOptical: (deltaYaw: number, deltaPitch: number) => void;
  onLockOptical: () => void;
  onCycleTutorialMode: () => void;
  onCycleCameraMode: () => void;
  onRunShots: () => void;
  onBeginBellTask: () => void;
  onMarkBellHadamard: () => void;
  onMarkBellCnot: () => void;
  onVerifyBellControl: () => void;
  onInspectBellQpu: () => void;
  onQueueBellExperiment: () => void;
  onAdvanceBellQuiz: () => void;
  onAnswerBellQuiz: (choice: "A" | "B" | "C") => void;
}) {
  const current = nearest.station;
  const guide = current ? STATION_GUIDES[current.id] : STATION_GUIDES.console;
  const helper = state.focus
    ? state.focus === "qpu"
      ? "This enclosure protects the ion-trap processor."
      : current?.description ?? "Inspect the station to learn what it does."
    : current?.description ?? "Walk toward the machine to reveal a station label.";
  const bellMission = getBellMissionStep(state.bellTask);
  const bellReady = state.systemTested && state.opticalAligned && state.qpuDoorOpen;

  const mission =
    current?.id === "console"
      ? {
          title: "Control desk mission",
          steps: ["Approach the console", "Run the system test", "Confirm CONTROL online"],
        }
      : current?.id === "control"
        ? {
            title: "Timing rack mission",
            steps: ["Move beside the rack", "Inspect the electronics", "Hold position to stabilize"],
          }
        : current?.id === "optical"
          ? {
              title: "Optical mission",
              steps: ["Approach the laser enclosure", "Align the optics", "Verify beam alignment"],
            }
          : current?.id === "qpu"
            ? {
                title: "QPU mission",
                steps: ["Open the service panel", "Release the latch", "Inspect the processor"],
              }
            : current?.id === "readout"
              ? {
                  title: "Readout mission",
                  steps: ["Approach the detector stack", "Arm the readout", "Confirm data path"],
                }
              : {
                  title: "Mission brief",
                steps: ["Move to a station", "Interact with E", "Complete the station task"],
                };
  const tutorialLabel =
    state.tutorialMode === "guided" ? "Guided" : state.tutorialMode === "standard" ? "Standard" : "Explorer";
  const cameraLabel =
    state.cameraMode === "walk" ? "Walk" : state.cameraMode === "overview" ? "Overview" : "Macro";
  const bellRate = state.bellShots > 0 ? Math.round(((state.bellHistogram.zeroZero + state.bellHistogram.oneOne) / Math.max(1, state.bellShots)) * 100) : 0;
  const missionStep = getMissionStep(state, enteredLab);

  return (
    <div className="rounded-[30px] border border-white/10 bg-[#0b1018] p-5 shadow-[0_24px_90px_rgba(0,0,0,0.36)]">
      <div className="flex items-center gap-2 text-sm text-white/60">
        <Sparkles size={15} className="text-cyan-200/80" />
        Lab status
      </div>
      <div className="mt-4 space-y-3">
        {state.storyAct !== "NORMAL" && state.storyAct !== "RECOVERED" && (
          <div className={`rounded-2xl border p-4 ${state.lightingMode === "critical" ? "border-red-300/30 bg-red-500/10" : "border-cyan-300/20 bg-cyan-300/10"}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/52">Emergency HUD</p>
                <p className="mt-2 text-lg font-medium tracking-[-0.03em] text-white">{state.storyAct === "ANOMALY" ? "QPU thermal instability" : state.storyAct === "DIAGNOSIS" ? "Diagnosis in progress" : state.storyAct === "STABILIZING" ? "Stabilizing cryogenics" : state.storyAct === "CALIBRATION" ? "Recalibrating control chain" : "Recovery validation"}</p>
                <p className="mt-2 text-sm leading-6 text-white/72">
                  TEMP {state.qpuTemperatureMk.toFixed(1)} mK | COOLING {state.cryogenics.heatLoad.toUpperCase()} | CH-02 {state.control.channels["CH-02"].toUpperCase()}
                </p>
              </div>
              <div className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/72">
                {state.lightingMode.toUpperCase()}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <ToolButton icon={Shield} label="Run diagnostics" onClick={onRunSystemDiagnostics} active />
              <ToolButton icon={ToggleLeft} label="Abort all" onClick={onAbortAllJobs} />
              <ToolButton icon={ToggleLeft} label="Isolate CH-02" onClick={onIsolateCh02} />
              <ToolButton icon={ToggleLeft} label="QPU safe mode" onClick={onEnterSafeMode} />
            </div>
          </div>
        )}
        <div className="rounded-2xl border border-white/10 bg-gradient-to-r from-cyan-300/10 via-white/5 to-purple-300/10 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">{missionStep.label}</p>
              <p className="mt-2 text-lg font-medium tracking-[-0.03em] text-white">{missionStep.title}</p>
            </div>
            <div className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/70">
              {missionStep.progressLabel}
            </div>
          </div>
          <p className="mt-2 text-sm leading-6 text-white/72">{missionStep.detail}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full border border-white/10 bg-black/25">
            <div className="h-full bg-gradient-to-r from-[#3A8DDE] via-[#38C6A3] to-[#7657C8]" style={{ width: `${missionStep.progressValue}%` }} />
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Layer 1 Objective</p>
          <p className="mt-2 text-lg font-medium tracking-[-0.03em] text-white">{guide.objective}</p>
          <p className="mt-2 text-sm leading-6 text-white/68">{current ? current.prompt : "Enter the lab and move to a station."}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Layer 2 Controls</p>
          <p className="mt-2 text-lg font-medium tracking-[-0.03em] text-white">{current?.name ?? "Entrance corridor"}</p>
          <p className="mt-2 text-sm leading-6 text-white/68">{guide.howTo}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.24em] text-white/52">
            <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-1">E interact</span>
            <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-1">R exit</span>
            <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-1">Tab overview</span>
            <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-1">Mouse look</span>
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Layer 3 Why does this matter?</p>
            <button
              type="button"
              onClick={onToggleWhy}
              className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/72 transition hover:border-white/20 hover:bg-white/10"
            >
              {state.whyOpen ? "Hide" : "Show"}
            </button>
          </div>
          <p className="mt-2 text-sm leading-6 text-white/68">{guide.why}</p>
          {state.whyOpen && (
            <div className="mt-3 rounded-2xl border border-white/10 bg-black/25 p-3 text-sm leading-6 text-white/68">
              <p>{helper}</p>
              <p className="mt-2 text-cyan-100/80">
                {state.focus === "qpu"
                  ? "Simplified visualization for educational purposes."
                  : "The physical room and the conceptual quantum flow are intentionally shown together."}
              </p>
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">{mission.title}</p>
          <div className="mt-2 space-y-2 text-sm leading-6 text-white/78">
            {mission.steps.map((step, index) => (
              <div key={step} className="flex items-start gap-2">
                <span className="mt-0.5 text-white/45">{index + 1}.</span>
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>
        {current?.id === "console" && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Timing control</p>
              <p className="mt-2 text-sm leading-6 text-white/68">Offset {state.calibrationOffset.toFixed(2)} ns | Target near 0.00 ns</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => onNudgeCalibration(-0.02)} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/74">Offset -</button>
                <button type="button" onClick={() => onNudgeCalibration(0.02)} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/74">Offset +</button>
                <button type="button" onClick={onLockCalibration} className="rounded-full border border-[#38C6A3]/30 bg-[#38C6A3]/10 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-[#222829]">Lock sync</button>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full border border-white/10 bg-black/25">
                <div className="h-full bg-[#3A8DDE]" style={{ width: `${Math.max(4, 100 - Math.abs(state.calibrationOffset) * 180)}%` }} />
              </div>
            </div>
            {(state.bellTask.step === "BUILD_H" || state.bellTask.step === "BUILD_CNOT") && (
              <div className="rounded-2xl border border-white/10 bg-[#ECEDEA]/92 p-4 text-[#222829]">
                <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-[#7657C8]/80">Bell circuit</p>
                <p className="mt-2 text-sm leading-6 text-[#30383B]/82">
                  {state.bellTask.step === "BUILD_H"
                    ? "Place a Hadamard on q0 to create superposition."
                    : "Place CNOT from q0 to q1 to entangle the pair."}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {state.bellTask.step === "BUILD_H" ? (
                    <button type="button" onClick={onMarkBellHadamard} className="rounded-full border border-[#38C6A3]/30 bg-[#38C6A3]/10 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-[#222829]">Place H on q0</button>
                  ) : (
                    <>
                      <button type="button" onClick={onMarkBellCnot} className="rounded-full border border-[#38C6A3]/30 bg-[#38C6A3]/10 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-[#222829]">Place CNOT q0 → q1</button>
                      <button type="button" onClick={onVerifyBellControl} className="rounded-full border border-[#7657C8]/30 bg-[#7657C8]/10 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-[#222829]">Verify control</button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        {current?.id === "optical" && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Optical control</p>
            <p className="mt-2 text-sm leading-6 text-white/68">
              Yaw {state.opticalYaw.toFixed(2)}° | Pitch {state.opticalPitch.toFixed(2)}° | Coupling {Math.round(state.opticalCoupling * 100)}%
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => onAdjustOptical(-0.05, 0)} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/74">Yaw -</button>
              <button type="button" onClick={() => onAdjustOptical(0.05, 0)} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/74">Yaw +</button>
              <button type="button" onClick={() => onAdjustOptical(0, -0.04)} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/74">Pitch -</button>
              <button type="button" onClick={() => onAdjustOptical(0, 0.04)} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/74">Pitch +</button>
              <button type="button" onClick={onLockOptical} className="rounded-full border border-[#38C6A3]/30 bg-[#38C6A3]/10 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-[#222829]">Lock alignment</button>
            </div>
          </div>
        )}
        {current?.id === "qpu" && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">QPU control</p>
            <p className="mt-2 text-sm leading-6 text-white/68">{state.qpuDoorOpen ? "Door open. You can inspect the interior." : "Release the latch and open the enclosure."}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ToolButton icon={ToggleLeft} label={state.qpuDoorOpen ? "Close QPU" : "Open QPU"} onClick={state.qpuDoorOpen ? onCloseQpu : onOpenQpu} active={state.qpuDoorOpen} />
            </div>
          </div>
        )}
        {current?.id === "readout" && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Readout</p>
            <p className="mt-2 text-sm leading-6 text-white/68">
              {state.bellTask.results.counts
                ? "The measurement histogram is ready to inspect."
                : "Run the Bell job from the console to generate readout data."}
            </p>
            {state.bellTask.results.counts ? (
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <MiniStat label="00" value={`${state.bellTask.results.counts["00"]}`} active />
                <MiniStat label="01" value={`${state.bellTask.results.counts["01"]}`} />
                <MiniStat label="10" value={`${state.bellTask.results.counts["10"]}`} />
                <MiniStat label="11" value={`${state.bellTask.results.counts["11"]}`} active />
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-white/10 bg-black/20 p-3 text-sm leading-6 text-white/68">
                No measurement data yet.
              </div>
            )}
            {state.bellTask.step === "ANALYZE_RESULTS" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <ToolButton icon={PlayCircle} label="Continue to quiz" onClick={onAdvanceBellQuiz} active />
              </div>
            )}
          </div>
        )}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Tutorial / Camera</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onCycleTutorialMode} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/74">
                {tutorialLabel}
              </button>
              <button type="button" onClick={onCycleCameraMode} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-white/74">
                {cameraLabel}
              </button>
            </div>
          </div>
          <p className="mt-2 text-sm leading-6 text-white/68">
            {state.tutorialMode === "guided"
              ? "Guided shows objectives, controls, why notes, and the queue."
              : state.tutorialMode === "standard"
                ? "Standard keeps the objective and controls, with optional explanations."
                : "Explorer keeps the UI lighter and only surfaces essential prompts."}
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <MiniStat label="Control" value={state.systemTested ? "ONLINE" : "STANDBY"} active={state.systemTested} />
          <MiniStat label="Optical" value={state.opticalAligned ? "ALIGNED" : `COUPLING ${Math.round(state.opticalCoupling * 100)}%`} active={state.opticalAligned} />
          <MiniStat label="Vacuum" value="NOMINAL" active />
          <MiniStat label="QPU" value={state.qpuDoorOpen ? "OPEN" : "SEALED"} active={state.qpuDoorOpen} />
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Bell task flow</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/42">{missionStep.progressLabel}</p>
          </div>
          <p className="mt-2 text-lg font-medium tracking-[-0.03em] text-white">{missionStep.title}</p>
          <p className="mt-2 text-sm leading-6 text-white/68">{missionStep.detail}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full border border-white/10 bg-black/25">
            <div className="h-full bg-gradient-to-r from-[#3A8DDE] via-[#38C6A3] to-[#7657C8]" style={{ width: `${missionStep.progressValue}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {state.bellTask.step === "GO_TO_CONSOLE" && <ToolButton icon={ArrowRight} label="Begin Bell task" onClick={onBeginBellTask} active />}
            {state.bellTask.step === "BUILD_H" && <ToolButton icon={Cpu} label="Place H on q0" onClick={onMarkBellHadamard} active />}
            {state.bellTask.step === "BUILD_CNOT" && <ToolButton icon={Cpu} label="Place CNOT q0 → q1" onClick={onMarkBellCnot} active />}
            {state.bellTask.step === "VERIFY_CONTROL" && <ToolButton icon={Shield} label="Run signal check" onClick={onVerifyBellControl} active />}
            {state.bellTask.step === "OPEN_QPU" && <ToolButton icon={ToggleLeft} label={state.qpuDoorOpen ? "Inspect QPU" : "Open QPU"} onClick={onInspectBellQpu} active={state.qpuDoorOpen} />}
            {state.bellTask.step === "QUEUE_EXPERIMENT" && <ToolButton icon={Waves} label="Queue Bell experiment" onClick={onQueueBellExperiment} active />}
            {state.bellTask.step === "ANALYZE_RESULTS" && <ToolButton icon={PlayCircle} label="Continue to quiz" onClick={onAdvanceBellQuiz} active />}
            {state.bellTask.step === "QUIZ" && (
              <>
                <ToolButton icon={Shield} label="A. Independent" onClick={() => onAnswerBellQuiz("A")} />
                <ToolButton icon={Shield} label="B. Correlated" onClick={() => onAnswerBellQuiz("B")} />
                <ToolButton icon={Shield} label="C. Always 00" onClick={() => onAnswerBellQuiz("C")} />
              </>
            )}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {missionStep.checklist.map((item) => (
              <div key={item} className="rounded-2xl border border-white/10 bg-black/18 px-3 py-2 text-sm text-white/74">
                {item}
              </div>
            ))}
          </div>
          {state.bellTask.results.counts && (
            <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Bell results</p>
                <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/42">{state.bellTask.results.shots} shots</p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <MiniStat label="00" value={`${state.bellTask.results.counts["00"]}`} active />
                <MiniStat label="01" value={`${state.bellTask.results.counts["01"]}`} />
                <MiniStat label="10" value={`${state.bellTask.results.counts["10"]}`} />
                <MiniStat label="11" value={`${state.bellTask.results.counts["11"]}`} active />
              </div>
              <p className="mt-3 text-sm leading-6 text-white/68">
                Strong 00 / 11 correlations are consistent with the expected Bell-state pattern.
              </p>
            </div>
          )}
          {state.bellTask.completed && (
            <div className="mt-4 rounded-2xl border border-[#38C6A3]/30 bg-[#38C6A3]/10 p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-[#38C6A3]">Task complete</p>
              <p className="mt-2 text-lg font-medium tracking-[-0.03em] text-white">Bell state prepared</p>
              <p className="mt-2 text-sm leading-6 text-white/72">
                You built the Bell circuit, ran the hardware pipeline, observed correlated shots, and answered the concept check.
              </p>
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Experiment queue</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/42">{bellReady ? "Bell ready" : "Prep chain"}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <ToolButton icon={Cpu} label={state.experimentSelected === "calibration" ? "Calibration running" : "Calibration"} onClick={onRunCalibration} active={state.experimentSelected === "calibration"} />
            <ToolButton icon={Waves} label={bellReady ? (state.experimentSelected === "bell" ? "Bell running" : "Bell state") : "Bell state locked"} onClick={onRunBell} active={state.experimentSelected === "bell"} />
            <ToolButton icon={ToggleLeft} label="Run shots" onClick={onRunShots} active={state.experimentSelected === "bell" && state.experimentRunning} />
          </div>
          <p className="mt-3 text-sm leading-6 text-white/68">
            {bellReady
              ? "The lab is ready for entanglement and readout."
              : "Run the diagnostic, align optics, and open the QPU before the Bell experiment becomes available."}
          </p>
          <p className="mt-3 text-xs uppercase tracking-[0.24em] text-white/44">
            Recovery focus: {bellMission.title}
          </p>
          {state.experimentSelected === "bell" && (
            <div className="mt-3 rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.24em] text-white/48">
                <span>Shots</span>
                <span>{state.bellShots}/{bellTotalShots(state.bellTask.experiment.selectedShots)}</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                <MiniStat label="00" value={`${state.bellHistogram.zeroZero}`} active />
                <MiniStat label="11" value={`${state.bellHistogram.oneOne}`} active />
                <MiniStat label="Other" value={`${state.bellHistogram.other}`} />
              </div>
              <p className="mt-2 text-sm leading-6 text-white/64">Correlated outcomes: {bellRate}%</p>
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">System log</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/42">{state.mystery.unknownJobVisible ? "1 unresolved" : "monitoring"}</p>
          </div>
          <div className="mt-3 space-y-2">
            {state.logs.slice(-4).map((entry) => (
              <div key={`${entry.time}-${entry.message}`} className="rounded-2xl border border-white/8 bg-black/20 px-3 py-2 text-sm leading-6 text-white/70">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/40">{entry.time}</span>
                <span className="ml-2">{entry.message}</span>
              </div>
            ))}
            {state.mystery.unknownJobVisible && (
              <div className="rounded-2xl border border-[#38C6A3]/20 bg-[#38C6A3]/10 px-3 py-2 text-sm leading-6 text-white/78">
                Unknown job {state.mystery.unknownJobId} remains in the log.
              </div>
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Glossary</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {GLOSSARY.map((item) => (
              <div key={item.term} className="rounded-2xl border border-white/8 bg-black/20 p-3">
                <p className="text-sm font-medium text-white">{item.term}</p>
                <p className="mt-1 text-sm leading-6 text-white/64">{item.definition}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <ToolButton icon={ArrowRight} label="Enter lab" onClick={onEnterLab} active />
        <ToolButton icon={Shield} label="Console" onClick={onGoToConsole} />
        <ToolButton icon={Waves} label="QPU" onClick={onGoToQpu} />
        <ToolButton icon={ToggleLeft} label="Open QPU" onClick={onOpenQpu} active={state.qpuDoorOpen} />
        <ToolButton icon={Cpu} label="System test" onClick={onSystemTest} active={state.systemTested} />
        <ToolButton icon={ScanSearch} label={state.overviewOpen ? "Hide overview" : "System overview"} onClick={onToggleOverview} active={state.overviewOpen} />
        <ToolButton icon={RotateCcw} label="Reset view" onClick={onReset} />
        <Link
          to="/#explore-research"
          className="inline-flex items-center gap-2 rounded-full border border-[#7657C8]/30 bg-[#7657C8]/12 px-4 py-2 text-sm text-white transition hover:border-[#7657C8]/50 hover:bg-[#7657C8]/18"
        >
          <ArrowRight size={14} />
          Explore research
        </Link>
      </div>

      <div className="mt-4 rounded-2xl border border-white/8 bg-white/5 p-4 text-sm leading-6 text-white/68">
        <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-white/42">Controls</p>
        <p className="mt-2">WASD move. Mouse look. Space jump. E interact. R exit inspect. Tab overview. Esc pause.</p>
      </div>
    </div>
  );
}
