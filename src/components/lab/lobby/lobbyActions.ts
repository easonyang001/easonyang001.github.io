import type { Dispatch, SetStateAction } from "react";
import { clamp } from "./math.ts";
import { createBellTaskState } from "./worldState.ts";
import type { BellTaskState, BellTaskStep, EmergencyResponse, WorldState } from "./types.ts";

/** Task, calibration and emergency transitions that only touch the world state. */
export function createLobbyActions(setState: Dispatch<SetStateAction<WorldState>>) {
  function updateBellTask(updater: (task: BellTaskState) => BellTaskState) {
    setState((current) => ({ ...current, bellTask: updater(current.bellTask) }));
  }

  function appendLog(message: string, time = new Date().toTimeString().slice(0, 8)) {
    setState((current) => ({
      ...current,
      logs: [...current.logs.slice(-7), { time, message }],
    }));
  }

  function startThermalAnomaly() {
    setState((current) => {
      if (current.storyAct !== "NORMAL") return current;
      return {
        ...current,
        storyAct: "ANOMALY",
        emergencyActive: true,
        lightingMode: "warning",
        qpuTemperatureMk: 21.7,
        qpuTargetTemperatureMk: 41.7,
        cryogenics: {
          ...current.cryogenics,
          stable: false,
          heatLoad: "high",
          mixingChamberMk: 21.7,
          stage100mK: 26.4,
        },
        control: {
          ...current.control,
          channels: { ...current.control.channels, "CH-02": "transmitting" },
          pulseQueue: current.control.pulseQueue.map((job) => (job.id === "#8393" ? { ...job, status: "active" } : job)),
        },
        logs: [...current.logs, { time: new Date().toTimeString().slice(0, 8), message: "QPU thermal drift detected" }],
      };
    });
  }

  function resolveEmergency(response: Exclude<EmergencyResponse, null>) {
    setState((current) => {
      const nextChannels = { ...current.control.channels };
      if (response === "abort-all") {
        nextChannels["CH-00"] = "idle";
        nextChannels["CH-01"] = "idle";
        nextChannels["CH-02"] = "idle";
        nextChannels["CH-03"] = "idle";
      } else if (response === "isolate-ch02") {
        nextChannels["CH-02"] = "isolated";
      } else if (response === "safe-mode") {
        nextChannels["CH-02"] = "safe";
      }

      return {
        ...current,
        emergencyResponse: response,
        emergencyActive: false,
        lightingMode: "recovery",
        storyAct: "STABILIZING",
        qpuTargetTemperatureMk: 16.2,
        control: {
          ...current.control,
          channels: nextChannels,
          pulseQueue: current.control.pulseQueue.map((job) =>
            job.channel === "CH-02" ? { ...job, status: response === "abort-all" ? "terminated" : "complete" } : job
          ),
        },
        mystery: {
          ...current.mystery,
          unknownJobVisible: true,
        },
        logs: [
          ...current.logs,
          { time: new Date().toTimeString().slice(0, 8), message: response === "abort-all" ? "All jobs aborted" : response === "isolate-ch02" ? "CH-02 isolated" : "QPU safe mode engaged" },
        ],
      };
    });
  }

  function setBellTaskStep(step: BellTaskStep, patch: Partial<BellTaskState> = {}) {
    updateBellTask((task) => ({ ...task, ...patch, step }));
  }

  function beginBellTask() {
    setState((current) => ({
      ...current,
      bellPrepared: false,
      experimentSelected: null,
      experimentRunning: false,
      bellShots: 0,
      bellHistogram: { zeroZero: 0, oneOne: 0, other: 0 },
      readoutArmed: false,
      whyOpen: false,
      focus: "console",
      bellTask: {
        ...createBellTaskState(),
        step: "BUILD_H",
      },
    }));
  }

  function markBellHadamard() {
    updateBellTask((task) => ({
      ...task,
      circuit: { ...task.circuit, hadamardQ0: true },
      step: "BUILD_CNOT",
    }));
  }

  function markBellCnot() {
    updateBellTask((task) => ({
      ...task,
      circuit: { ...task.circuit, cnotQ0Q1: true },
      step: "VERIFY_CONTROL",
    }));
  }

  function verifyBellControl() {
    setState((current) => ({
      ...current,
      systemTested: true,
      timingAligned: true,
      calibrationState: "complete",
      qpuValidated: false,
      storyAct: current.storyAct === "RECOVERY_CHECK" || current.storyAct === "CALIBRATION" ? "VALIDATION" : current.storyAct,
      focus: "console",
      bellTask: {
        ...current.bellTask,
        hardware: { ...current.bellTask.hardware, controlVerified: true },
        step: "OPEN_QPU",
      },
    }));
  }

  function inspectBellQpu() {
    setState((current) => ({
      ...current,
      qpuLatchReleased: true,
      qpuDoorOpen: true,
      focus: "qpu",
      bellTask: {
        ...current.bellTask,
        hardware: {
          ...current.bellTask.hardware,
          qpuOpened: true,
          qpuInspected: true,
        },
        step: "QUEUE_EXPERIMENT",
      },
    }));
  }

  function queueBellExperiment() {
    setState((current) => {
      const bellCircuit = current.bellTask.circuit.hadamardQ0 && current.bellTask.circuit.cnotQ0Q1;
      const calibrationReady = current.calibrationState === "complete" || current.timingAligned;
      if (!(current.systemTested && current.opticalAligned && current.qpuDoorOpen && calibrationReady)) {
        return {
          ...current,
          storyAct: current.storyAct === "RECOVERY_CHECK" ? "CALIBRATION" : current.storyAct,
          whyOpen: true,
          overviewOpen: true,
          focus: current.focus ?? "console",
        };
      }
      return {
        ...current,
        experimentSelected: "bell",
        experimentRunning: true,
        bellPrepared: true,
        storyAct: "VALIDATION",
        readoutArmed: true,
        bellShots: 0,
        bellHistogram: { zeroZero: 0, oneOne: 0, other: 0 },
        whyOpen: false,
        focus: "readout",
        experiment: {
          ...current.experiment,
          circuit: bellCircuit ? ["H", "CNOT"] : current.experiment.circuit,
          shotsRequested: 1024,
          shotsCompleted: 0,
          jobState: "executing",
          result: null,
        },
        bellTask: {
          ...current.bellTask,
          experiment: { ...current.bellTask.experiment, jobStatus: "queued", selectedShots: 1024 },
          step: "RUNNING",
        },
      };
    });
  }

  function advanceBellQuiz() {
    setBellTaskStep("QUIZ");
  }

  function answerBellQuiz(choice: "A" | "B" | "C") {
    setState((current) => {
      const attempts = current.bellTask.quiz.attempts + 1;
      const correct = choice === "B";
      return {
        ...current,
        bellPrepared: true,
        readoutArmed: true,
        experimentRunning: false,
        bellTask: {
          ...current.bellTask,
          quiz: {
            answered: true,
            correct,
            attempts,
            choice,
          },
          step: correct ? "COMPLETE" : "QUIZ",
          completed: correct,
          experiment: {
            ...current.bellTask.experiment,
            jobStatus: correct ? "complete" : current.bellTask.experiment.jobStatus,
          },
        },
        qpuValidated: correct,
        storyAct: correct ? "RECOVERED" : current.storyAct,
      };
    });
  }

  function runCalibration() {
    setState((current) => ({
      ...current,
      experimentSelected: "calibration",
      experimentRunning: true,
      calibrationState: "running",
      storyAct: "CALIBRATION",
      whyOpen: false,
      focus: "console",
      paused: false,
    }));
  }

  function runBellState() {
    queueBellExperiment();
  }

  function toggleWhy() {
    setState((current) => ({ ...current, whyOpen: !current.whyOpen }));
  }

  function nudgeCalibration(delta: number) {
    setState((current) => ({
      ...current,
      calibrationOffset: clamp(current.calibrationOffset + delta, -0.5, 0.5),
      experimentSelected: "calibration",
      experimentRunning: true,
      calibrationState: "running",
      storyAct: "CALIBRATION",
      focus: "console",
    }));
  }

  function lockCalibration() {
    setState((current) => {
      const aligned = Math.abs(current.calibrationOffset) < 0.08;
      return {
        ...current,
        timingAligned: aligned,
        systemTested: aligned,
        experimentRunning: !aligned,
        experimentSelected: aligned ? null : "calibration",
        calibrationState: aligned ? "complete" : "running",
        storyAct: aligned ? "VALIDATION" : "CALIBRATION",
      };
    });
  }

  function adjustOptical(deltaYaw: number, deltaPitch: number) {
    setState((current) => {
      const opticalYaw = clamp(current.opticalYaw + deltaYaw, -0.9, 0.9);
      const opticalPitch = clamp(current.opticalPitch + deltaPitch, -0.55, 0.55);
      const coupling = clamp(1 - (Math.abs(opticalYaw) * 0.8 + Math.abs(opticalPitch) * 1.15), 0, 1);
      return {
        ...current,
        opticalYaw,
        opticalPitch,
        opticalCoupling: coupling,
        opticalAligned: coupling > 0.95,
      };
    });
  }

  function lockOptical() {
    setState((current) => {
      const aligned = current.opticalCoupling > 0.95;
      return {
        ...current,
        opticalAligned: aligned,
        systemTested: aligned ? current.systemTested : current.systemTested,
        experimentSelected: aligned ? current.experimentSelected : "calibration",
        storyAct: aligned && current.storyAct === "ANOMALY" ? "DIAGNOSIS" : current.storyAct,
      };
    });
  }

  function closeQpu() {
    setState((current) => ({
      ...current,
      qpuDoorOpen: false,
      qpuLatchReleased: false,
      focus: null,
    }));
  }

  function runSystemDiagnostics() {
    setState((current) => ({
      ...current,
      storyAct: current.storyAct === "ANOMALY" || current.storyAct === "DIAGNOSIS" ? "DIAGNOSIS" : current.storyAct,
      logs: [...current.logs, { time: new Date().toTimeString().slice(0, 8), message: "Running system diagnostics" }],
      whyOpen: true,
      overviewOpen: true,
    }));
    appendLog("Diagnostic sweep started");
  }

  function abortAllJobs() {
    resolveEmergency("abort-all");
  }

  function isolateCh02() {
    resolveEmergency("isolate-ch02");
  }

  function enterSafeMode() {
    resolveEmergency("safe-mode");
  }

  function runShots() {
    queueBellExperiment();
  }

  function cycleTutorialMode() {
    setState((current) => {
      const next =
        current.tutorialMode === "guided"
          ? "standard"
          : current.tutorialMode === "standard"
            ? "explorer"
            : "guided";
      return { ...current, tutorialMode: next };
    });
  }

  function cycleCameraMode() {
    setState((current) => {
      const next =
        current.cameraMode === "walk"
          ? "overview"
          : current.cameraMode === "overview"
            ? "macro"
            : "walk";
      return { ...current, cameraMode: next };
    });
  }

  return {
    startThermalAnomaly,
    beginBellTask,
    markBellHadamard,
    markBellCnot,
    verifyBellControl,
    inspectBellQpu,
    queueBellExperiment,
    advanceBellQuiz,
    answerBellQuiz,
    runCalibration,
    runBellState,
    toggleWhy,
    nudgeCalibration,
    lockCalibration,
    adjustOptical,
    lockOptical,
    closeQpu,
    runSystemDiagnostics,
    abortAllJobs,
    isolateCh02,
    enterSafeMode,
    runShots,
    cycleTutorialMode,
    cycleCameraMode,
  };
}
