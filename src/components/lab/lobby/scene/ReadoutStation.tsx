import { RailLight, StationLabel } from "./props.tsx";
import type { WorldState } from "../types.ts";

export function ReadoutStation({ armed, experimentRunning, state }: { armed: boolean; experimentRunning: boolean; state: WorldState }) {
  const pulse = experimentRunning ? 0.34 : armed ? 0.2 : 0.08;
  return (
    <group position={[4.4, 0, -1.8]}>
      <mesh castShadow receiveShadow position={[0, 0.98, 0]}>
        <boxGeometry args={[1.8, 2.15, 1.0]} />
        <meshStandardMaterial color="#252B2D" roughness={0.46} metalness={0.22} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.3, 0.48]}>
        <boxGeometry args={[1.25, 0.85, 0.06]} />
        <meshStandardMaterial color="#30383B" roughness={0.22} metalness={0.45} emissive="#3A8DDE" emissiveIntensity={pulse + (state.readout.buffer > 0 ? 0.12 : 0)} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.3, 0.51]}>
        <boxGeometry args={[1.1, 0.58, 0.02]} />
        <meshStandardMaterial color="#ECEDEA" emissive="#E5A43A" emissiveIntensity={pulse * 0.9} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.56, 0.48]}>
        <boxGeometry args={[1.0, 0.18, 0.06]} />
        <meshStandardMaterial color="#30383B" roughness={0.56} metalness={0.2} emissive={armed ? "#38C6A3" : "#000000"} emissiveIntensity={armed ? 0.08 : 0} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.12, 0.45]}>
        <cylinderGeometry args={[0.1, 0.1, 0.08, 18]} />
        <meshStandardMaterial color="#B9BEC0" roughness={0.4} metalness={0.35} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.34, 0.12, 0.45]}>
        <cylinderGeometry args={[0.08, 0.08, 0.08, 16]} />
        <meshStandardMaterial color="#B9BEC0" roughness={0.4} metalness={0.35} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.34, 0.12, 0.45]}>
        <cylinderGeometry args={[0.08, 0.08, 0.08, 16]} />
        <meshStandardMaterial color="#B9BEC0" roughness={0.4} metalness={0.35} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.98, -0.62]}>
        <boxGeometry args={[0.92, 0.6, 0.06]} />
        <meshStandardMaterial color="#252B2D" roughness={0.34} metalness={0.34} emissive="#3A8DDE" emissiveIntensity={pulse * 0.3} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.98, -0.66]}>
        <boxGeometry args={[0.8, 0.48, 0.02]} />
        <meshStandardMaterial color="#ECEDEA" emissive="#3A8DDE" emissiveIntensity={pulse * 0.32} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.6, -0.05]}>
        <boxGeometry args={[0.9, 0.1, 0.8]} />
        <meshStandardMaterial color="#ECEDEA" emissive="#7657C8" emissiveIntensity={pulse * 0.35} transparent opacity={0.16} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.0, -0.05]}>
        <boxGeometry args={[1.4, 0.06, 0.92]} />
        <meshStandardMaterial color="#252B2D" roughness={0.7} metalness={0.15} />
      </mesh>
      <RailLight position={[0, 2.04, 0]} width={1.6} />
      <StationLabel text="Readout" />
    </group>
  );
}
