import type { BellTaskState, StoryAct, WorldState } from "./types.ts";
import { BELL_TASK_TOTAL_STEPS } from "./worldState.ts";

export function getBellMissionStep(task: BellTaskState) {
  const stepIndex =
    task.step === "GO_TO_CONSOLE"
      ? 1
      : task.step === "BUILD_H" || task.step === "BUILD_CNOT"
        ? 2
        : task.step === "VERIFY_CONTROL"
          ? 3
          : task.step === "OPEN_QPU"
            ? 4
            : task.step === "QUEUE_EXPERIMENT"
              ? 5
              : task.step === "RUNNING" || task.step === "ANALYZE_RESULTS"
                ? 6
                : 7;

  const title =
    task.step === "GO_TO_CONSOLE"
      ? "Go to Main Console"
      : task.step === "BUILD_H"
        ? "Build Bell circuit"
        : task.step === "BUILD_CNOT"
          ? "Add entangling gate"
          : task.step === "VERIFY_CONTROL"
            ? "Verify control electronics"
            : task.step === "OPEN_QPU"
              ? "Open the QPU enclosure"
              : task.step === "QUEUE_EXPERIMENT"
                ? "Queue Bell experiment"
                : task.step === "RUNNING"
                  ? "Running Bell shots"
                  : task.step === "ANALYZE_RESULTS"
                    ? "Analyze measurement results"
                    : task.step === "QUIZ"
                      ? "Answer the check question"
                      : "Bell state complete";

  const detail =
    task.step === "GO_TO_CONSOLE"
      ? "Walk to the Main Console and begin the Bell workflow."
      : task.step === "BUILD_H"
        ? "Place a Hadamard gate on q0."
        : task.step === "BUILD_CNOT"
          ? "Add CNOT from q0 to q1."
          : task.step === "VERIFY_CONTROL"
            ? "Run the control signal check before opening the processor."
            : task.step === "OPEN_QPU"
              ? "Open the QPU and inspect the processor assembly."
              : task.step === "QUEUE_EXPERIMENT"
                ? "Select 1024 shots and queue the Bell job."
                : task.step === "RUNNING"
                  ? "The circuit is being uploaded, executed, and measured."
                  : task.step === "ANALYZE_RESULTS"
                    ? "Look for strong 00 / 11 correlations in the histogram."
                    : task.step === "QUIZ"
                      ? "Choose the outcome pattern that matches a Bell state."
                      : "You prepared a Bell state and collected measurement data.";

  const checklist =
    task.step === "GO_TO_CONSOLE"
      ? ["Go to Main Console", "Begin the Bell task", "Open the circuit workspace"]
      : task.step === "BUILD_H"
        ? ["Place H on q0", "Create superposition", "Then place CNOT"]
        : task.step === "BUILD_CNOT"
          ? ["Place CNOT q0→q1", "Entangle the qubits", "Verify the circuit"]
          : task.step === "VERIFY_CONTROL"
            ? ["Run signal check", "Verify timing", "Unlock the QPU"]
            : task.step === "OPEN_QPU"
              ? ["Open the QPU", "Inspect the processor", "Return to console"]
              : task.step === "QUEUE_EXPERIMENT"
                ? ["Select 1024 shots", "Queue Bell experiment", "Run the job"]
                : task.step === "RUNNING"
                  ? ["Control pulses", "QPU execution", "Readout acquisition"]
                  : task.step === "ANALYZE_RESULTS"
                    ? ["Study the histogram", "Look for 00 / 11", "Answer the concept question"]
                    : task.step === "QUIZ"
                      ? ["Choose the correlated pattern", "Confirm Bell signature", "Complete the task"]
                      : ["Bell state prepared", "Results analyzed", "Task complete"];

  return {
    label: "TASK 05",
    title,
    detail,
    progressLabel: `${stepIndex} / ${BELL_TASK_TOTAL_STEPS}`,
    progressValue: (stepIndex / BELL_TASK_TOTAL_STEPS) * 100,
    checklist,
    completed: task.completed,
  };
}

export function getMissionStep(state: WorldState, enteredLab: boolean) {
  const temp = `${state.qpuTemperatureMk.toFixed(1)} mK`;
  const stepMap: Record<StoryAct, { label: string; title: string; detail: string; progressLabel: string; progressValue: number; checklist: string[] }> = {
    NORMAL: {
      label: "ACT 0",
      title: enteredLab ? "Normal entry" : "Enter the lab",
      detail: "Walk the room and keep an eye on the baseline telemetry.",
      progressLabel: "READY",
      progressValue: 10,
      checklist: ["Observe the room", "Approach the machine", "Watch baseline telemetry"],
    },
    ANOMALY: {
      label: "ACT 1",
      title: "Thermal anomaly",
      detail: `QPU thermal drift detected. Temperature ${temp}.`,
      progressLabel: "WARNING",
      progressValue: 22,
      checklist: ["Notice the warning", "Open the dashboard", "Find the heat source"],
    },
    DIAGNOSIS: {
      label: "ACT 2",
      title: "Diagnosis",
      detail: "Inspect the cryostat and control electronics for the source of heat load.",
      progressLabel: "SCANNING",
      progressValue: 34,
      checklist: ["Inspect QPU", "Inspect control rack", "Read the logs"],
    },
    EMERGENCY_RESPONSE: {
      label: "ACT 3",
      title: "Emergency response",
      detail: "Choose how to remove the fault and protect the QPU.",
      progressLabel: "ACTION",
      progressValue: 46,
      checklist: ["Abort all", "Isolate CH-02", "Enter safe mode"],
    },
    STABILIZING: {
      label: "ACT 4",
      title: "Stabilization",
      detail: `Cooling is recovering. Current mixing chamber ${temp}.`,
      progressLabel: "COOLING",
      progressValue: 58,
      checklist: ["Watch temperature fall", "Wait for stable cooling", "Confirm heat load normal"],
    },
    RECOVERY_CHECK: {
      label: "ACT 5",
      title: "Recovery check",
      detail: "Thermal excursion ended. Calibration is no longer trustworthy.",
      progressLabel: "CHECK",
      progressValue: 68,
      checklist: ["Recalibrate", "Inspect logs", "Prepare Bell validation"],
    },
    CALIBRATION: {
      label: "ACT 6",
      title: "Calibration",
      detail: "Recalibrate the control chain before you trust the machine again.",
      progressLabel: state.calibrationState === "running" ? "RUNNING" : "READY",
      progressValue: 78,
      checklist: ["Run calibration", "Lock sync", "Validate control"],
    },
    VALIDATION: {
      label: "ACT 7",
      title: "Bell validation",
      detail: "Build the Bell circuit and validate the recovered QPU with repeated shots.",
      progressLabel: state.qpuValidated ? "PASSED" : "RUNNING",
      progressValue: 88,
      checklist: ["Build H + CNOT", "Run 1024 shots", "Check 00 / 11 correlation"],
    },
    RECOVERED: {
      label: "ACT 8",
      title: "System restored",
      detail: "The QPU is back online and the machine has been validated.",
      progressLabel: "RESTORED",
      progressValue: 100,
      checklist: ["QPU online", "Control calibrated", "Bell validation passed"],
    },
    MYSTERY: {
      label: "LOG",
      title: "Unresolved event",
      detail: "An unknown pulse job remains in the system log.",
      progressLabel: "HOOK",
      progressValue: 100,
      checklist: ["Review job #8393", "Trace CH-02", "Leave the mystery for later"],
    },
  };
  return stepMap[state.storyAct];
}
