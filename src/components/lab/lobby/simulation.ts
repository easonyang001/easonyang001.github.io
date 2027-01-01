import { clamp, lerp } from "./math.ts";
import type { BellJobStatus, LabLightingMode, WorldState } from "./types.ts";

export type EventFlags = {
  warningLogged: boolean;
  criticalLogged: boolean;
  recoveryLogged: boolean;
  shutdownLogged: boolean;
  calibrationLogged: boolean;
};

export function createEventFlags(): EventFlags {
  return { warningLogged: false, criticalLogged: false, recoveryLogged: false, shutdownLogged: false, calibrationLogged: false };
}

/** One frame of the thermal/calibration story. Mutates `flags` so each log line is written once. */
export function advanceWorld(current: WorldState, dt: number, flags: EventFlags): WorldState {
  const next = { ...current };
  const heating = current.storyAct === "ANOMALY" || current.storyAct === "DIAGNOSIS" || current.storyAct === "EMERGENCY_RESPONSE";
  const cooling = current.storyAct === "STABILIZING" || current.storyAct === "RECOVERY_CHECK" || current.storyAct === "CALIBRATION" || current.storyAct === "VALIDATION" || current.storyAct === "RECOVERED";
  const responseActive = current.emergencyResponse !== null;
  const targetTemp = cooling || responseActive ? 16.2 : current.qpuTargetTemperatureMk;
  let temperature = current.qpuTemperatureMk;

  if (heating && !responseActive) {
    temperature = clamp(temperature + dt * 5.1, 15.4, 41.7);
  } else {
    const coolRate = current.emergencyResponse === "safe-mode" ? 6.5 : current.emergencyResponse === "abort-all" ? 5.2 : 4.4;
    temperature = lerp(temperature, targetTemp, 1 - Math.exp(-coolRate * dt));
  }

  const stage50K = lerp(current.cryogenics.stage50K, responseActive ? 46.8 : 47.9, 1 - Math.exp(-1.4 * dt));
  const stage4K = lerp(current.cryogenics.stage4K, responseActive ? 4.2 : 4.3, 1 - Math.exp(-1.4 * dt));
  const stage100mK = lerp(current.cryogenics.stage100mK, temperature > 20 ? Math.max(temperature + 4, 23) : 16.2, 1 - Math.exp(-1.8 * dt));
  const mixingChamberMk = lerp(current.cryogenics.mixingChamberMk, temperature, 1 - Math.exp(-2.8 * dt));

  const heatLoad = temperature > 20 ? "high" : "normal";
  const nextLighting: LabLightingMode =
    temperature > 35 ? "critical" : temperature > 20 ? "warning" : current.storyAct === "RECOVERED" ? "normal" : current.storyAct === "STABILIZING" ? "recovery" : current.lightingMode;

  const updatedControl = {
    ...current.control,
    clockLocked: temperature < 35 && current.emergencyResponse !== "safe-mode",
    channels: {
      ...current.control.channels,
      "CH-02":
        current.emergencyResponse === "abort-all"
          ? "idle"
          : current.emergencyResponse === "isolate-ch02"
            ? "isolated"
            : current.emergencyResponse === "safe-mode"
              ? "safe"
              : heating
                ? "transmitting"
                : current.control.channels["CH-02"],
    },
    pulseQueue:
      current.emergencyResponse === "abort-all"
        ? current.control.pulseQueue.map((job) => ({ ...job, status: job.channel === "CH-02" ? "terminated" : job.status }))
        : current.control.pulseQueue,
  };

  const logs = [...current.logs];
  if (temperature >= 21.7 && !flags.warningLogged) {
    flags.warningLogged = true;
    logs.push({ time: new Date().toTimeString().slice(0, 8), message: "SYSTEM WARNING: QPU thermal drift detected" });
  }
  if (temperature >= 41.7 && !flags.criticalLogged) {
    flags.criticalLogged = true;
    logs.push({ time: new Date().toTimeString().slice(0, 8), message: "CRYOGENIC INSTABILITY threshold reached" });
  }

  const calibrationRunning = current.experimentSelected === "calibration" && current.experimentRunning;
  const calibrationOffset = calibrationRunning ? lerp(current.calibrationOffset, 0, 1 - Math.exp(-1.9 * dt)) : current.calibrationOffset;
  const calibrationComplete = calibrationRunning && Math.abs(calibrationOffset) < 0.03;

  if (calibrationComplete) {
    if (!flags.calibrationLogged) {
      flags.calibrationLogged = true;
      logs.push({ time: new Date().toTimeString().slice(0, 8), message: "Calibration complete" });
    }
    next.calibrationState = "complete";
    next.timingAligned = true;
    next.systemTested = true;
    next.experimentRunning = false;
    next.experimentSelected = null;
    next.storyAct = "VALIDATION";
  } else if (calibrationRunning) {
    next.calibrationState = "running";
  }

  if (temperature <= 18.9 && current.storyAct === "STABILIZING") {
    if (!flags.recoveryLogged) {
      flags.recoveryLogged = true;
      logs.push({ time: new Date().toTimeString().slice(0, 8), message: "Thermal stability restored; calibration invalid" });
    }
    next.storyAct = "RECOVERY_CHECK";
    next.calibrationState = "invalid";
    next.qpuValidated = false;
  }

  if (current.storyAct === "RECOVERY_CHECK" && current.calibrationState === "complete") {
    next.storyAct = "VALIDATION";
  }

  if (temperature < 20 && current.storyAct === "RECOVERED") {
    next.lightingMode = "normal";
  } else {
    next.lightingMode = nextLighting;
  }

  if (temperature > 50 && current.emergencyResponse === null) {
    if (!flags.shutdownLogged) {
      flags.shutdownLogged = true;
      logs.push({ time: new Date().toTimeString().slice(0, 8), message: "AUTOMATIC QPU PROTECTION engaged" });
    }
    next.emergencyResponse = "safe-mode";
    next.storyAct = "STABILIZING";
    next.qpuTargetTemperatureMk = 16.2;
    return {
      ...next,
      qpuTemperatureMk: temperature,
      qpuTargetTemperatureMk: 16.2,
      cryogenics: {
        ...next.cryogenics,
        stable: false,
        heatLoad,
        stage50K,
        stage4K,
        stage100mK,
        mixingChamberMk,
      },
      control: updatedControl,
      logs,
    };
  }

  const validationReady = next.storyAct === "VALIDATION" && next.calibrationState === "complete";
  if (validationReady && next.experiment.result && next.qpuValidated) {
    next.storyAct = "RECOVERED";
    next.lightingMode = "normal";
  }

  return {
    ...next,
    qpuTemperatureMk: temperature,
    qpuTargetTemperatureMk: targetTemp,
    cryogenics: {
      ...next.cryogenics,
      stable: temperature < 20,
      heatLoad,
      stage50K,
      stage4K,
      stage100mK,
      mixingChamberMk,
    },
    control: updatedControl,
    readout: {
      ...next.readout,
      ready: temperature < 30 && next.calibrationState !== "invalid",
      buffer: Math.min(1024, next.readout.buffer),
      fidelity: temperature < 20 ? 0.985 : temperature < 30 ? 0.957 : 0.912,
    },
  };
}

/** Shot count of the Bell experiment: at least 1024, or more if selected. */
export function bellTotalShots(selectedShots: number): number {
  return Math.max(1024, selectedShots);
}

/** Adds one batch of simulated Bell-state shots to the histogram. */
export function advanceBellShots(current: WorldState, totalShots: number, batchSize: number): WorldState {
  if (current.bellTask.step !== "RUNNING" || current.experimentSelected !== "bell" || !current.experimentRunning) {
    return current;
  }

  const remaining = Math.max(0, totalShots - current.bellShots);
  const nextBatch = Math.min(batchSize, remaining);
  let zeroZero = current.bellHistogram.zeroZero;
  let oneOne = current.bellHistogram.oneOne;
  let other = current.bellHistogram.other;
  for (let i = 0; i < nextBatch; i += 1) {
    const sample = Math.random();
    if (sample < 0.492) zeroZero += 1;
    else if (sample < 0.5) other += 1;
    else if (sample < 0.508) other += 1;
    else oneOne += 1;
  }
  const nextShot = current.bellShots + nextBatch;
  const finished = nextShot >= totalShots;
  const jobStatus: BellJobStatus =
    nextShot < 64
      ? "queued"
      : nextShot < 128
        ? "uploading"
        : nextShot < 256
          ? "control"
          : nextShot < 768
            ? "executing"
            : nextShot < totalShots
              ? "measuring"
              : "readout";

  if (finished) {
    return {
      ...current,
      bellShots: totalShots,
      bellHistogram: { zeroZero, oneOne, other },
      experimentRunning: false,
      bellPrepared: true,
      readoutArmed: true,
      bellTask: {
        ...current.bellTask,
        experiment: { ...current.bellTask.experiment, jobStatus: "readout" },
        results: {
          shots: totalShots,
          counts: {
            "00": zeroZero,
            "01": Math.floor(other / 2),
            "10": other - Math.floor(other / 2),
            "11": oneOne,
          },
        },
        step: "ANALYZE_RESULTS",
      },
    };
  }

  return {
    ...current,
    bellShots: nextShot,
    bellHistogram: { zeroZero, oneOne, other },
    readoutArmed: true,
    bellTask: {
      ...current.bellTask,
      experiment: { ...current.bellTask.experiment, jobStatus },
      results: { shots: nextShot, counts: null },
    },
  };
}
