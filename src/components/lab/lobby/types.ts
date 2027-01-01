export type Vec2 = { x: number; z: number };
export type StationId = "console" | "control" | "optical" | "qpu" | "readout";
export type FocusId = StationId | null;
export type Proximity = "far" | "discover" | "ready" | "focused";
export type ExperimentId = "calibration" | "bell";
export type TutorialMode = "guided" | "standard" | "explorer";
export type CameraMode = "walk" | "overview" | "macro";
export type StoryAct =
  | "NORMAL"
  | "ANOMALY"
  | "DIAGNOSIS"
  | "EMERGENCY_RESPONSE"
  | "STABILIZING"
  | "RECOVERY_CHECK"
  | "CALIBRATION"
  | "VALIDATION"
  | "RECOVERED"
  | "MYSTERY";
export type LabLightingMode = "normal" | "warning" | "critical" | "recovery";
export type EmergencyResponse = "abort-all" | "isolate-ch02" | "safe-mode" | null;
export type ChannelStatus = "idle" | "transmitting" | "isolated" | "safe";
export type PulseJobStatus = "queued" | "active" | "complete" | "terminated";
export type PulseJob = {
  id: string;
  channel: "CH-00" | "CH-01" | "CH-02" | "CH-03";
  label: string;
  status: PulseJobStatus;
};
export type LabLogEntry = {
  time: string;
  message: string;
};
export type BellTaskStep =
  | "GO_TO_CONSOLE"
  | "BUILD_H"
  | "BUILD_CNOT"
  | "VERIFY_CONTROL"
  | "OPEN_QPU"
  | "QUEUE_EXPERIMENT"
  | "RUNNING"
  | "ANALYZE_RESULTS"
  | "QUIZ"
  | "COMPLETE";
export type BellJobStatus = "idle" | "queued" | "uploading" | "control" | "executing" | "measuring" | "readout" | "complete";
export type BellTaskState = {
  step: BellTaskStep;
  circuit: {
    hadamardQ0: boolean;
    cnotQ0Q1: boolean;
  };
  hardware: {
    controlVerified: boolean;
    qpuOpened: boolean;
    qpuInspected: boolean;
  };
  experiment: {
    selectedShots: number;
    jobStatus: BellJobStatus;
  };
  results: {
    shots: number;
    counts: { "00": number; "01": number; "10": number; "11": number } | null;
  };
  quiz: {
    answered: boolean;
    correct: boolean;
    attempts: number;
    choice: "A" | "B" | "C" | null;
  };
  completed: boolean;
};

export type StationSpec = {
  id: StationId;
  name: string;
  position: Vec2;
  size: Vec2;
  prompt: string;
  description: string;
  kind: "console" | "rack" | "optical" | "qpu" | "readout";
};

export type NearestStation = { station: StationSpec | null; proximity: Proximity; ready: boolean };

export type WorldState = {
  storyAct: StoryAct;
  lightingMode: LabLightingMode;
  emergencyActive: boolean;
  emergencyResponse: EmergencyResponse;
  qpuTemperatureMk: number;
  qpuTargetTemperatureMk: number;
  calibrationState: "valid" | "invalid" | "running" | "complete";
  qpuValidated: boolean;
  systemTested: boolean;
  opticalAligned: boolean;
  timingAligned: boolean;
  readoutArmed: boolean;
  qpuLatchReleased: boolean;
  qpuDoorOpen: boolean;
  bellPrepared: boolean;
  experimentSelected: ExperimentId | null;
  experimentRunning: boolean;
  calibrationOffset: number;
  bellShots: number;
  bellHistogram: { zeroZero: number; oneOne: number; other: number };
  opticalYaw: number;
  opticalPitch: number;
  opticalCoupling: number;
  whyOpen: boolean;
  tutorialMode: TutorialMode;
  cameraMode: CameraMode;
  focus: FocusId;
  paused: boolean;
  overviewOpen: boolean;
  bellTask: BellTaskState;
  cryogenics: {
    stable: boolean;
    heatLoad: "normal" | "high";
    stage50K: number;
    stage4K: number;
    stage100mK: number;
    mixingChamberMk: number;
  };
  control: {
    clockLocked: boolean;
    channels: {
      "CH-00": ChannelStatus;
      "CH-01": ChannelStatus;
      "CH-02": ChannelStatus;
      "CH-03": ChannelStatus;
    };
    pulseQueue: PulseJob[];
  };
  readout: {
    ready: boolean;
    fidelity: number;
    buffer: number;
  };
  experiment: {
    circuit: Array<"H" | "X" | "Z" | "CNOT" | "M">;
    shotsRequested: number;
    shotsCompleted: number;
    jobState: "idle" | "compiling" | "uploading" | "executing" | "measuring" | "analyzing" | "done";
    result: { "00": number; "01": number; "10": number; "11": number; correlation: number } | null;
  };
  logs: LabLogEntry[];
  mystery: {
    unknownJobVisible: boolean;
    unknownJobId: string;
  };
};
