import { useMemo } from "react";
import { Html } from "@react-three/drei";
import { distance2 } from "../math.ts";
import { ROOM, STATIONS, WALL_THICKNESS } from "../stations.ts";
import type { CameraMode, NearestStation, Vec2, WorldState } from "../types.ts";
import { CameraRig } from "./CameraRig.tsx";
import { ControlRack } from "./ControlRack.tsx";
import { MainConsole } from "./MainConsole.tsx";
import { OpticalStation } from "./OpticalStation.tsx";
import { QpuEnclosure } from "./QpuEnclosure.tsx";
import { ReadoutStation } from "./ReadoutStation.tsx";
import { StationLabel } from "./props.tsx";

export function LabRoom({
  player,
  yaw,
  pitch,
  jumpHeight,
  state,
  nearest,
  cameraMode,
}: {
  player: Vec2;
  yaw: number;
  pitch: number;
  jumpHeight: number;
  state: WorldState;
  nearest: NearestStation;
  cameraMode: CameraMode;
}) {
  const roofLights = useMemo(
    () => [
      [-5.0, 3.45, 3.0] as [number, number, number],
      [5.0, 3.45, -3.0] as [number, number, number],
    ],
    []
  );
  const isCritical = state.lightingMode === "critical";
  const isWarning = state.lightingMode === "warning";

  return (
    <>
      <color attach="background" args={[isCritical ? "#150a0a" : isWarning ? "#171009" : "#050a14"]} />
      <fog attach="fog" args={[isCritical ? "#150a0a" : isWarning ? "#171009" : "#050a14", 10, 26]} />
      <ambientLight intensity={isCritical ? 0.38 : isWarning ? 0.4 : 0.36} color={isCritical ? "#ffb4b4" : "#94a3b8"} />
      <hemisphereLight intensity={isCritical ? 0.34 : 0.4} color={isCritical ? "#ffb4b4" : "#7dd3fc"} groundColor="#0f172a" />
      <directionalLight position={[5, 8, 6]} intensity={isCritical ? 0.65 : 0.55} color={isCritical ? "#ffb4b4" : "#dbeafe"} castShadow />
      <directionalLight position={[-6, 5, -4]} intensity={isCritical ? 0.45 : 0.38} color={isCritical ? "#ef4444" : "#8B5CF6"} />
      <pointLight position={[2.2, 1.7, 0.15]} intensity={isCritical ? 0.6 : 2.2} distance={7} color={isCritical ? "#ef4444" : "#38C6A3"} />
      <pointLight position={[-3.8, 1.9, 3.0]} intensity={1.3} distance={6} color="#3A8DDE" />
      <pointLight position={[4.4, 1.7, -1.7]} intensity={1.0} distance={5} color="#E5A43A" />

      <CameraRig player={player} yaw={yaw} pitch={pitch} jumpHeight={jumpHeight} focus={state.focus} cameraMode={cameraMode} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[ROOM.width, ROOM.depth]} />
        <meshStandardMaterial color="#101b2c" roughness={0.85} metalness={0.15} />
      </mesh>

      <gridHelper args={[24, 48, isCritical ? "#b91c1c" : "#334155", isCritical ? "#5c1f1f" : "#1e293b"]} position={[0, 0.02, 0]} />

      <mesh position={[0, ROOM.height / 2, -ROOM.depth / 2]} receiveShadow>
        <boxGeometry args={[ROOM.width, ROOM.height, WALL_THICKNESS]} />
        <meshStandardMaterial color="#131f30" roughness={0.78} metalness={0.18} />
      </mesh>
      <mesh position={[0, ROOM.height / 2, ROOM.depth / 2]} receiveShadow>
        <boxGeometry args={[ROOM.width, ROOM.height, WALL_THICKNESS]} />
        <meshStandardMaterial color="#131f30" roughness={0.78} metalness={0.18} />
      </mesh>
      <mesh position={[-ROOM.width / 2, ROOM.height / 2, 0]} receiveShadow>
        <boxGeometry args={[WALL_THICKNESS, ROOM.height, ROOM.depth]} />
        <meshStandardMaterial color="#131f30" roughness={0.78} metalness={0.18} />
      </mesh>
      <mesh position={[ROOM.width / 2, ROOM.height / 2, 0]} receiveShadow>
        <boxGeometry args={[WALL_THICKNESS, ROOM.height, ROOM.depth]} />
        <meshStandardMaterial color="#131f30" roughness={0.78} metalness={0.18} />
      </mesh>

      <mesh position={[0, ROOM.height - 0.08, 0]} receiveShadow>
        <boxGeometry args={[ROOM.width - 0.5, 0.08, ROOM.depth - 0.5]} />
        <meshStandardMaterial color="#060c16" roughness={0.9} metalness={0.1} />
      </mesh>

      {roofLights.map((position) => (
        <group key={position.join(",")} position={position}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.9, 0.08, 0.26]} />
            <meshStandardMaterial color="#e2e8f0" emissive="#bae6fd" emissiveIntensity={0.9} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 3.0, 0]} receiveShadow>
        <boxGeometry args={[12.8, 0.06, 0.14]} />
        <meshStandardMaterial color="#dbeafe" emissive="#38C6A3" emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[0, 0.16, 0]} receiveShadow>
        <boxGeometry args={[ROOM.width - 1.2, 0.02, ROOM.depth - 1.1]} />
        <meshStandardMaterial color="#0a121c" roughness={0.88} metalness={0.12} />
      </mesh>

      <MainConsole
        tested={state.systemTested}
        experimentSelected={state.experimentSelected}
        experimentRunning={state.experimentRunning}
        state={state}
      />
      <ControlRack state={state} />
      <OpticalStation aligned={state.opticalAligned} state={state} />
      <QpuEnclosure
        doorOpen={state.qpuDoorOpen}
        latchReleased={state.qpuLatchReleased}
        focus={state.focus === "qpu"}
        experimentRunning={state.experimentRunning}
        state={state}
      />
      <ReadoutStation armed={state.readoutArmed} experimentRunning={state.experimentRunning} state={state} />

      <group position={[0, 1.0, 0]}>
        {STATIONS.map((station) => {
          const show = distance2(player, station.position) < 4.2;
          const ready = nearest.station?.id === station.id && nearest.ready;
          const focused = state.focus === station.id;
          if (!show && !focused) return null;
          return (
            <group key={station.id} position={[station.position.x, 2.05, station.position.z]}>
              <StationLabel text={focused ? `${station.name}  [R] EXIT` : ready ? `${station.name}  [E] INSPECT` : station.name} active={ready || focused} />
            </group>
          );
        })}
      </group>

      <Html center position={[0, 4.4, -1.0]}>
        <div className="rounded-full border border-black/10 bg-white/80 px-4 py-2 text-[10px] uppercase tracking-[0.32em] text-black/55 backdrop-blur-sm">
          {state.focus ? `Inspecting ${nearest.station?.name ?? "station"}` : "First-person lab foundation"}
        </div>
      </Html>
    </>
  );
}
