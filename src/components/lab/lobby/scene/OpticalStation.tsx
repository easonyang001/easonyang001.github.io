import { RailLight, StationLabel } from "./props.tsx";
import type { WorldState } from "../types.ts";

export function OpticalStation({ aligned, state }: { aligned: boolean; state: WorldState }) {
  return (
    <group position={[-0.2, 0, -2.4]}>
      <mesh castShadow receiveShadow position={[0, 0.95, 0]}>
        <boxGeometry args={[2.7, 1.7, 1.4]} />
        <meshStandardMaterial color="#30383B" roughness={0.42} metalness={0.24} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.72, 1.0, 0.5]}>
        <boxGeometry args={[0.75, 0.3, 0.08]} />
        <meshStandardMaterial color="#252B2D" roughness={0.28} metalness={0.5} emissive="#3A8DDE" emissiveIntensity={0.08} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.72, 1.0, 0.5]}>
        <boxGeometry args={[0.6, 0.14, 0.02]} />
        <meshStandardMaterial color="#ECEDEA" emissive="#3A8DDE" emissiveIntensity={0.12} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.96, 0.68]}>
        <boxGeometry args={[1.55, 0.2, 0.06]} />
        <meshStandardMaterial color="#ECEDEA" emissive="#E5A43A" emissiveIntensity={0.12} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.42, 1.06, -0.52]} rotation={[0, 0, aligned ? 0.45 : 0.1]}>
        <boxGeometry args={[0.24, 0.28, 0.14]} />
        <meshStandardMaterial color="#B9BEC0" roughness={0.36} metalness={0.48} emissive={state.opticalCoupling > 0.95 ? "#38C6A3" : "#000000"} emissiveIntensity={state.opticalCoupling > 0.95 ? 0.08 : 0} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.02, 1.05, -0.3]} rotation={[0, 0, aligned ? -0.35 : -0.12]}>
        <boxGeometry args={[0.18, 0.12, 0.12]} />
        <meshStandardMaterial color="#ECEDEA" roughness={0.2} metalness={0.65} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.9, 0.94, -0.32]}>
        <cylinderGeometry args={[0.08, 0.08, 0.5, 16]} />
        <meshStandardMaterial color="#7657C8" emissive="#7657C8" emissiveIntensity={0.12} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.88, 0.58, 0.78]}>
        <cylinderGeometry args={[0.06, 0.06, 0.2, 12]} />
        <meshStandardMaterial color="#ECEDEA" emissive="#3A8DDE" emissiveIntensity={0.08} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.05, 0.0]}>
        <boxGeometry args={[1.9, 0.08, 0.2]} />
        <meshStandardMaterial color="#252B2D" roughness={0.7} metalness={0.15} />
      </mesh>
      <RailLight position={[0, 1.92, 0]} width={1.8} />
      <StationLabel text="Optical control" />
    </group>
  );
}
