import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { lerp } from "../math.ts";
import { StationLabel } from "./props.tsx";
import type { WorldState } from "../types.ts";

export function QpuEnclosure({
  doorOpen,
  latchReleased,
  focus,
  experimentRunning,
  state,
}: {
  doorOpen: boolean;
  latchReleased: boolean;
  focus: boolean;
  experimentRunning: boolean;
  state: WorldState;
}) {
  const doorRef = useRef<THREE.Group>(null);
  const latchARef = useRef<THREE.Group>(null);
  const latchBRef = useRef<THREE.Group>(null);
  const innerRingRef = useRef<THREE.Group>(null);
  const shutterRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const openTarget = doorOpen ? 1 : 0;
    const door = doorRef.current;
    if (door) {
      door.rotation.y = lerp(door.rotation.y, -1.12 * openTarget, delta * 8);
    }

    const latchTarget = latchReleased ? 1 : 0;
    if (latchARef.current) {
      latchARef.current.rotation.z = lerp(latchARef.current.rotation.z, -0.7 * latchTarget, delta * 10);
      latchARef.current.position.x = lerp(latchARef.current.position.x, 1.56 + 0.18 * latchTarget, delta * 10);
    }
    if (latchBRef.current) {
      latchBRef.current.rotation.z = lerp(latchBRef.current.rotation.z, 0.7 * latchTarget, delta * 10);
      latchBRef.current.position.x = lerp(latchBRef.current.position.x, 1.56 + 0.18 * latchTarget, delta * 10);
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.y += delta * (experimentRunning ? 0.85 : focus ? 0.45 : 0.16);
    }
    if (shutterRef.current) {
      shutterRef.current.position.z = lerp(shutterRef.current.position.z, doorOpen ? 0.18 : 0.0, delta * 8);
    }
  });

  const warningPulse = state.lightingMode === "critical" ? 0.42 : state.lightingMode === "warning" ? 0.22 : 0.08;
  return (
    <group position={[1.9, 0, 0.1]}>
      <mesh castShadow receiveShadow position={[0, 1.08, 0]}>
        <boxGeometry args={[3.7, 2.15, 2.15]} />
        <meshStandardMaterial color="#101826" roughness={0.42} metalness={0.3} emissive={state.lightingMode === "critical" ? "#ef4444" : "#67e8f9"} emissiveIntensity={warningPulse * 0.12} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.93, 0]}>
        <boxGeometry args={[3.7, 0.16, 2.15]} />
        <meshStandardMaterial color="#1d2738" roughness={0.5} metalness={0.24} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.22, 0]}>
        <boxGeometry args={[3.7, 0.18, 2.15]} />
        <meshStandardMaterial color="#1d2738" roughness={0.5} metalness={0.24} />
      </mesh>
      <mesh castShadow receiveShadow position={[-1.78, 1.08, 0]}>
        <boxGeometry args={[0.16, 2.15, 2.15]} />
        <meshStandardMaterial color="#283244" roughness={0.4} metalness={0.28} />
      </mesh>
      <mesh castShadow receiveShadow position={[1.78, 1.08, 0]}>
        <boxGeometry args={[0.16, 2.15, 2.15]} />
        <meshStandardMaterial color="#283244" roughness={0.4} metalness={0.28} />
      </mesh>

      <group ref={doorRef} position={[1.56, 1.02, 1.03]}>
        <mesh castShadow receiveShadow position={[0, 0, 0]}>
          <boxGeometry args={[0.28, 1.98, 0.12]} />
          <meshStandardMaterial color="#1d2738" roughness={0.34} metalness={0.42} />
        </mesh>
        <mesh castShadow receiveShadow position={[-0.65, 0, -0.02]}>
          <boxGeometry args={[1.4, 1.98, 0.06]} />
          <meshStandardMaterial color="#0b1018" roughness={0.18} metalness={0.34} transparent opacity={0.7} />
        </mesh>
        <mesh castShadow receiveShadow position={[-0.1, 0.32, -0.03]}>
          <boxGeometry args={[0.96, 0.28, 0.02]} />
          <meshStandardMaterial color="#67e8f9" emissive="#67e8f9" emissiveIntensity={0.1} transparent opacity={0.26} />
        </mesh>
        <group ref={latchARef} position={[0.56, 0.7, 0.09]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.34, 0.08, 0.12]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.55} />
          </mesh>
          <mesh castShadow receiveShadow position={[0.2, 0, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.16, 14]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.32} metalness={0.45} />
          </mesh>
        </group>
        <group ref={latchBRef} position={[0.56, 1.35, 0.09]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.34, 0.08, 0.12]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.55} />
          </mesh>
          <mesh castShadow receiveShadow position={[0.2, 0, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.16, 14]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.32} metalness={0.45} />
          </mesh>
        </group>
      </group>

      <group ref={shutterRef} position={[-0.15, 1.08, 0]}>
        <mesh castShadow receiveShadow position={[0, 0, 0]}>
          <cylinderGeometry args={[0.88, 0.88, 1.2, 32, 1, true]} />
          <meshStandardMaterial color="#0d1320" roughness={0.3} metalness={0.42} />
        </mesh>
        <mesh castShadow receiveShadow position={[0, 0, 0.52]}>
          <cylinderGeometry args={[0.56, 0.56, 1.0, 24, 1, true]} />
          <meshStandardMaterial color="#111827" roughness={0.34} metalness={0.34} />
        </mesh>
        <group ref={innerRingRef} position={[0, 0, 0]}>
          <mesh castShadow receiveShadow>
            <torusGeometry args={[0.78, 0.035, 12, 48]} />
            <meshStandardMaterial color="#67e8f9" emissive="#67e8f9" emissiveIntensity={0.34} transparent opacity={0.82} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0, 0.38]}>
            <torusGeometry args={[0.5, 0.03, 12, 48]} />
            <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={0.28} transparent opacity={0.8} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0, -0.12]}>
            <sphereGeometry args={[0.12, 16, 16]} />
            <meshStandardMaterial color="#e0f2fe" emissive="#67e8f9" emissiveIntensity={0.72} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, -0.4, 0]}>
            <boxGeometry args={[0.06, 0.6, 0.06]} />
            <meshStandardMaterial color="#dbeafe" emissive="#67e8f9" emissiveIntensity={0.1} />
          </mesh>
          <mesh castShadow receiveShadow position={[0.42, 0.02, 0]}>
            <boxGeometry args={[0.2, 0.05, 0.28]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.34} metalness={0.5} />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.42, -0.02, 0]}>
            <boxGeometry args={[0.2, 0.05, 0.28]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.34} metalness={0.5} />
          </mesh>
        </group>
      </group>

      <mesh castShadow receiveShadow position={[0, 0.82, -0.55]}>
        <boxGeometry args={[2.6, 0.16, 0.16]} />
        <meshStandardMaterial color="#1f2937" roughness={0.52} metalness={0.18} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.5, -0.55]}>
        <boxGeometry args={[2.6, 0.12, 0.12]} />
        <meshStandardMaterial color="#1f2937" roughness={0.52} metalness={0.18} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.16, -0.53]}>
        <boxGeometry args={[0.86, 1.0, 0.08]} />
        <meshStandardMaterial color="#09111b" roughness={0.24} metalness={0.28} emissive="#67e8f9" emissiveIntensity={0.08} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.16, -0.49]}>
        <boxGeometry args={[0.72, 0.78, 0.02]} />
        <meshStandardMaterial color="#dbeafe" emissive={state.lightingMode === "critical" ? "#ef4444" : "#67e8f9"} emissiveIntensity={experimentRunning ? 0.24 : 0.1 + warningPulse * 0.35} />
      </mesh>
      <mesh castShadow receiveShadow position={[0.1, 0.5, -0.05]}>
        <cylinderGeometry args={[0.06, 0.06, 0.5, 12]} />
        <meshStandardMaterial color="#67e8f9" emissive={state.lightingMode === "critical" ? "#ef4444" : "#67e8f9"} emissiveIntensity={warningPulse * 0.25} />
      </mesh>
      <mesh castShadow receiveShadow position={[-0.1, 0.58, 0.06]}>
        <cylinderGeometry args={[0.05, 0.05, 0.4, 12]} />
        <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={warningPulse * 0.22} />
      </mesh>
      <StationLabel text="QPU enclosure" active={focus || doorOpen} />
    </group>
  );
}
