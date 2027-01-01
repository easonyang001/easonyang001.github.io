import type { StationId, StationSpec } from "./types.ts";

export const ROOM = {
  width: 24,
  depth: 18,
  height: 4.4,
};

export const STATIONS: StationSpec[] = [
  {
    id: "console",
    name: "Main Console",
    position: { x: -3.8, z: 3.0 },
    size: { x: 2.4, z: 1.4 },
    prompt: "Inspect the control desk.",
    description: "The control desk shows the health of the whole machine.",
    kind: "console",
  },
  {
    id: "control",
    name: "Control Electronics",
    position: { x: -4.5, z: 0.5 },
    size: { x: 1.8, z: 1.0 },
    prompt: "Inspect the timing rack.",
    description: "Classical electronics coordinate timing and control signals.",
    kind: "rack",
  },
  {
    id: "optical",
    name: "Optical / Laser Control",
    position: { x: -0.2, z: -2.4 },
    size: { x: 2.8, z: 1.5 },
    prompt: "Inspect the laser enclosure.",
    description: "Controlled light is routed through enclosed optics toward the processor.",
    kind: "optical",
  },
  {
    id: "qpu",
    name: "Vacuum / QPU Enclosure",
    position: { x: 1.9, z: 0.1 },
    size: { x: 3.4, z: 2.2 },
    prompt: "Open the service panel.",
    description: "The processor is protected inside this enclosure.",
    kind: "qpu",
  },
  {
    id: "readout",
    name: "Readout Station",
    position: { x: 4.4, z: -1.8 },
    size: { x: 1.8, z: 1.2 },
    prompt: "Inspect the detector stack.",
    description: "This subsystem turns signal into classical data.",
    kind: "readout",
  },
];

export const STATION_GUIDES: Record<StationId, { objective: string; howTo: string; why: string }> = {
  console: {
    objective: "Check whether the classical control chain is healthy.",
    howTo: "Approach the desk and run the diagnostic from the console surface or the control panel buttons.",
    why: "The quantum device only works when the classical electronics are synchronized and stable.",
  },
  control: {
    objective: "Inspect the timing rack that coordinates pulse delivery.",
    howTo: "Walk beside the rack to read the timing display and see the sync indicators.",
    why: "Nanosecond-level timing determines whether the control pulses arrive at the right moment.",
  },
  optical: {
    objective: "Align the laser path so the beam couples cleanly into the trap.",
    howTo: "Move near the optical table and tune the beam path until the coupling indicator turns healthy.",
    why: "If the beam misses the ion trap, the experiment loses fidelity even if everything else is correct.",
  },
  qpu: {
    objective: "Open the enclosure safely and inspect the trapped-ion processor.",
    howTo: "Release the latch, open the door, then inspect the ion chain and housing.",
    why: "The QPU is the protected physical center of the system, but it still depends on everything around it.",
  },
  readout: {
    objective: "Convert the quantum outcome into classical data you can analyze.",
    howTo: "Approach the detector stack and arm the readout before measuring the experiment.",
    why: "Measurement turns many repeated quantum shots into a probability distribution you can read.",
  },
};

export const GLOSSARY = [
  {
    term: "Qubit",
    definition: "A quantum information unit represented here by trapped ions inside the QPU enclosure.",
  },
  {
    term: "Ion trap",
    definition: "The physical hardware that holds ions in place so lasers can manipulate them precisely.",
  },
  {
    term: "Fidelity",
    definition: "A simple measure of how closely the lab output matches the intended experiment.",
  },
  {
    term: "Shot",
    definition: "One repeated run of the experiment that contributes to the final measurement histogram.",
  },
];

export const WALL_THICKNESS = 0.2;
