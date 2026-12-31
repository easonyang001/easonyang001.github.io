import { StationLabel, useCanvasTexture } from "./props.tsx";
import type { ExperimentId, WorldState } from "../types.ts";

function ConsoleDisplay({
  tested,
  experimentSelected,
  experimentRunning,
  state,
}: {
  tested: boolean;
  experimentSelected: ExperimentId | null;
  experimentRunning: boolean;
  state: WorldState;
}) {
  const queueLabel = state.storyAct === "VALIDATION" ? "RECOVERY VALIDATION" : experimentSelected === "bell" ? "BELL STATE" : "CALIBRATION";
  const texture = useCanvasTexture(
    [
      "Q-LAB // SYSTEM",
      `QPU            ${state.qpuTemperatureMk.toFixed(1)} mK`,
      `CRYO           ${state.cryogenics.stable ? "STABLE" : "DRIFT"}`,
      `CONTROL        ${tested ? "ONLINE" : "STANDBY"}`,
      `CH-02          ${state.control.channels["CH-02"].toUpperCase()}`,
      `CALIBRATION    ${state.calibrationState.toUpperCase()}`,
      `VALIDATION     ${state.bellPrepared ? "ARMED" : "STANDBY"}`,
      `READOUT        ${state.readout.ready ? "READY" : "STANDBY"}`,
      `QUEUE          ${queueLabel}`,
      `EXPERIMENT     ${experimentRunning ? "RUNNING" : state.storyAct}`,
    ],
    "#67e8f9"
  );

  return (
    <mesh position={[0, 0.72, 0.67]}>
      <planeGeometry args={[1.55, 0.82]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}

export function MainConsole({
  tested,
  experimentSelected,
  experimentRunning,
  state,
}: {
  tested: boolean;
  experimentSelected: ExperimentId | null;
  experimentRunning: boolean;
  state: WorldState;
}) {
  return (
    <group position={[-3.8, 0, 3.0]}>
      <mesh castShadow receiveShadow position={[0, 0.48, 0]}>
        <boxGeometry args={[2.6, 0.9, 1.3]} />
        <meshStandardMaterial color="#252B2D" roughness={0.56} metalness={0.22} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.95, -0.02]} rotation={[-0.12, 0, 0]}>
        <boxGeometry args={[2.35, 0.16, 1.1]} />
        <meshStandardMaterial color="#30383B" roughness={0.46} metalness={0.3} />
      </mesh>
      <ConsoleDisplay
        tested={tested}
        experimentSelected={experimentSelected}
        experimentRunning={experimentRunning}
        state={state}
      />
      <mesh castShadow receiveShadow position={[-0.98, 0.95, 0.46]}>
        <boxGeometry args={[0.16, 0.16, 0.16]} />
        <meshStandardMaterial color="#38C6A3" emissive="#38C6A3" emissiveIntensity={0.45} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.72, 0.95, 0.46]}>
        <cylinderGeometry args={[0.07, 0.07, 0.08, 16]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.45} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.45, 0.95, 0.46]}>
        <cylinderGeometry args={[0.07, 0.07, 0.08, 16]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.45} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.65, 0.93, 0.52]}>
        <boxGeometry args={[0.5, 0.1, 0.14]} />
        <meshStandardMaterial color="#30383B" emissive="#7657C8" emissiveIntensity={0.14} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.95, 0.95, 0.48]}>
        <cylinderGeometry args={[0.1, 0.1, 0.08, 18]} />
        <meshStandardMaterial color="#B9BEC0" roughness={0.4} metalness={0.25} />
      </mesh>
      <StationLabel text="Main console" active />
    </group>
  );
}
