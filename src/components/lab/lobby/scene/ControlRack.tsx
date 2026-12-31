import { StationLabel } from "./props.tsx";
import type { WorldState } from "../types.ts";

export function ControlRack({ state }: { state: WorldState }) {
  const ch02Pulse = state.control.channels["CH-02"] === "transmitting" ? 0.62 : state.control.channels["CH-02"] === "isolated" ? 0.12 : state.control.channels["CH-02"] === "safe" ? 0.18 : 0.06;
  return (
    <group position={[-4.5, 0, 0.5]}>
      <mesh castShadow receiveShadow position={[0, 1.0, 0]}>
        <boxGeometry args={[1.25, 2.0, 1.0]} />
        <meshStandardMaterial color="#252B2D" roughness={0.52} metalness={0.24} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.46, 0.47]}>
        <boxGeometry args={[0.92, 0.38, 0.05]} />
        <meshStandardMaterial color="#30383B" roughness={0.36} metalness={0.4} emissive="#3A8DDE" emissiveIntensity={ch02Pulse} />
      </mesh>
      <mesh position={[0, 1.46, 0.49]}>
        <boxGeometry args={[0.82, 0.26, 0.02]} />
        <meshStandardMaterial color="#ECEDEA" emissive="#3A8DDE" emissiveIntensity={ch02Pulse} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.95, 0.48]}>
        <boxGeometry args={[0.95, 0.18, 0.06]} />
        <meshStandardMaterial color="#30383B" roughness={0.5} metalness={0.18} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.28, 0.72, 0.48]}>
        <cylinderGeometry args={[0.08, 0.08, 0.08, 14]} />
        <meshStandardMaterial color="#B9BEC0" roughness={0.5} metalness={0.05} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.0, 0.72, 0.48]}>
        <cylinderGeometry args={[0.08, 0.08, 0.08, 14]} />
        <meshStandardMaterial color="#d8d8d8" roughness={0.5} metalness={0.05} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.28, 0.72, 0.48]}>
        <cylinderGeometry args={[0.08, 0.08, 0.08, 14]} />
        <meshStandardMaterial color="#d8d8d8" roughness={0.5} metalness={0.05} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.3, 0.45]}>
        <boxGeometry args={[0.96, 0.28, 0.06]} />
        <meshStandardMaterial color="#ECEDEA" roughness={0.72} metalness={0.02} emissive={state.storyAct === "ANOMALY" ? "#E5A43A" : "#000000"} emissiveIntensity={state.storyAct === "ANOMALY" ? 0.14 : 0} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.04, 0.42]}>
        <boxGeometry args={[1.08, 0.12, 0.08]} />
        <meshStandardMaterial color="#ECEDEA" roughness={0.78} metalness={0.02} />
      </mesh>
      <StationLabel text="Control electronics" />
    </group>
  );
}
