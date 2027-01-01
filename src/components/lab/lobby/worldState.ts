import type { BellTaskState, WorldState } from "./types.ts";

export const BELL_TASK_STORAGE_KEY = "quantumLab.task05";
export const BELL_TASK_TOTAL_STEPS = 7;

export function createBellTaskState(): BellTaskState {
  return {
    step: "GO_TO_CONSOLE",
    circuit: { hadamardQ0: false, cnotQ0Q1: false },
    hardware: { controlVerified: false, qpuOpened: false, qpuInspected: false },
    experiment: { selectedShots: 1024, jobStatus: "idle" },
    results: { shots: 0, counts: null },
    quiz: { answered: false, correct: false, attempts: 0, choice: null },
    completed: false,
  };
}

export function loadBellTaskState(): BellTaskState {
  if (typeof window === "undefined") {
    return createBellTaskState();
  }

  const fallback = createBellTaskState();
  const raw = window.localStorage.getItem(BELL_TASK_STORAGE_KEY);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<BellTaskState>;
    return {
      ...fallback,
      ...parsed,
      circuit: { ...fallback.circuit, ...(parsed.circuit ?? {}) },
      hardware: { ...fallback.hardware, ...(parsed.hardware ?? {}) },
      experiment: { ...fallback.experiment, ...(parsed.experiment ?? {}) },
      results: { ...fallback.results, ...(parsed.results ?? {}) },
      quiz: { ...fallback.quiz, ...(parsed.quiz ?? {}) },
    };
  } catch {
    return fallback;
  }
}

export const EMERGENCY_STATE_STORAGE_KEY = "quantumLab.emergencyScenario.v1";

export function createWorldState(): WorldState {
  return {
    storyAct: "NORMAL",
    lightingMode: "normal",
    emergencyActive: false,
    emergencyResponse: null,
    qpuTemperatureMk: 15.4,
    qpuTargetTemperatureMk: 15.4,
    calibrationState: "valid",
    qpuValidated: false,
    systemTested: false,
    opticalAligned: false,
    timingAligned: false,
    readoutArmed: false,
    qpuLatchReleased: false,
    qpuDoorOpen: false,
    bellPrepared: false,
    experimentSelected: null,
    experimentRunning: false,
    calibrationOffset: 0.32,
    bellShots: 0,
    bellHistogram: { zeroZero: 0, oneOne: 0, other: 0 },
    opticalYaw: 0.24,
    opticalPitch: -0.08,
    opticalCoupling: 0.63,
    whyOpen: false,
    tutorialMode: "guided",
    cameraMode: "walk",
    focus: null,
    paused: false,
    overviewOpen: false,
    bellTask: loadBellTaskState(),
    cryogenics: {
      stable: true,
      heatLoad: "normal",
      stage50K: 47.9,
      stage4K: 4.3,
      stage100mK: 16.8,
      mixingChamberMk: 15.4,
    },
    control: {
      clockLocked: true,
      channels: {
        "CH-00": "idle",
        "CH-01": "idle",
        "CH-02": "idle",
        "CH-03": "idle",
      },
      pulseQueue: [
        { id: "#8391", channel: "CH-00", label: "H(Q0)", status: "complete" },
        { id: "#8392", channel: "CH-01", label: "CNOT(Q0,Q1)", status: "complete" },
        { id: "#8393", channel: "CH-02", label: "continuous-drive", status: "active" },
        { id: "#8394", channel: "CH-02", label: "unknown", status: "queued" },
        { id: "#8395", channel: "CH-02", label: "unknown", status: "queued" },
      ],
    },
    readout: {
      ready: true,
      fidelity: 0.975,
      buffer: 0,
    },
    experiment: {
      circuit: ["H", "CNOT"],
      shotsRequested: 1024,
      shotsCompleted: 0,
      jobState: "idle",
      result: null,
    },
    logs: [
      { time: "23:13:41", message: "QPU temp rising" },
      { time: "23:13:45", message: "CH-02 high duty cycle" },
      { time: "23:13:48", message: "thermal warning" },
    ],
    mystery: {
      unknownJobVisible: false,
      unknownJobId: "#8393",
    },
  };
}

export function loadWorldState(): WorldState {
  const fallback = createWorldState();
  if (typeof window === "undefined") return fallback;
  const raw = window.localStorage.getItem(EMERGENCY_STATE_STORAGE_KEY);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<WorldState>;
    return {
      ...fallback,
      ...parsed,
      cryogenics: { ...fallback.cryogenics, ...(parsed.cryogenics ?? {}) },
      control: {
        ...fallback.control,
        ...(parsed.control ?? {}),
        channels: { ...fallback.control.channels, ...(parsed.control?.channels ?? {}) },
        pulseQueue: Array.isArray(parsed.control?.pulseQueue) ? parsed.control!.pulseQueue : fallback.control.pulseQueue,
      },
      readout: { ...fallback.readout, ...(parsed.readout ?? {}) },
      experiment: { ...fallback.experiment, ...(parsed.experiment ?? {}) },
      logs: Array.isArray(parsed.logs) ? parsed.logs : fallback.logs,
      mystery: { ...fallback.mystery, ...(parsed.mystery ?? {}) },
      bellTask: { ...fallback.bellTask, ...(parsed.bellTask ?? {}) },
    };
  } catch {
    return fallback;
  }
}
