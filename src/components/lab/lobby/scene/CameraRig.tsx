import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { lerp } from "../math.ts";
import type { CameraMode, FocusId, StationId, Vec2 } from "../types.ts";

export function CameraRig({
  player,
  yaw,
  pitch,
  jumpHeight,
  focus,
  cameraMode,
}: {
  player: Vec2;
  yaw: number;
  pitch: number;
  jumpHeight: number;
  focus: FocusId;
  cameraMode: CameraMode;
}) {
  const { camera } = useThree();
  const focusTargets: Record<StationId, { position: [number, number, number]; target: [number, number, number]; fov: number }> = {
    console: { position: [-4.4, 1.9, 5.0], target: [-3.8, 1.5, 3.0], fov: 50 },
    control: { position: [-5.1, 1.9, 1.7], target: [-4.5, 1.45, 0.5], fov: 50 },
    optical: { position: [0.2, 1.88, -1.1], target: [-0.2, 1.38, -2.4], fov: 48 },
    qpu: { position: [3.3, 1.82, 2.4], target: [2.2, 1.44, 0.15], fov: 46 },
    readout: { position: [5.0, 1.88, -0.1], target: [4.4, 1.4, -1.7], fov: 50 },
  };

  useFrame(() => {
    if (cameraMode === "overview") {
      const perspective = camera as THREE.PerspectiveCamera;
      camera.position.lerp(new THREE.Vector3(0, 7.5, 7.8), 0.08);
      camera.lookAt(0, 1.0, 0);
      perspective.fov = lerp(perspective.fov, 44, 0.08);
      perspective.updateProjectionMatrix();
      return;
    }

    if (focus) {
      const target = focusTargets[focus];
      const adjustedTarget = cameraMode === "macro" && focus === "qpu" ? [1.9, 1.25, 0.15] as [number, number, number] : target.target;
      const adjustedPosition = cameraMode === "macro" && focus === "qpu" ? [2.8, 1.7, 1.9] as [number, number, number] : target.position;
      const perspective = camera as THREE.PerspectiveCamera;
      camera.position.lerp(new THREE.Vector3(adjustedPosition[0], adjustedPosition[1], adjustedPosition[2]), 0.08);
      camera.lookAt(adjustedTarget[0], adjustedTarget[1], adjustedTarget[2]);
      perspective.fov = lerp(perspective.fov, target.fov, 0.08);
      perspective.updateProjectionMatrix();
      return;
    }

    const forward = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
    const desiredPosition = new THREE.Vector3(player.x, 0, player.z)
      .addScaledVector(forward, -3.85)
      .add(new THREE.Vector3(0, 2.15 + jumpHeight * 0.65, 0));
    camera.position.lerp(desiredPosition, 0.11);
    const lookTarget = new THREE.Vector3(player.x, 1.25 + jumpHeight * 0.9 + pitch * 0.45, player.z).addScaledVector(forward, 1.0);
    camera.lookAt(lookTarget);
    const perspective = camera as THREE.PerspectiveCamera;
    perspective.fov = lerp(perspective.fov, 58, 0.08);
    perspective.updateProjectionMatrix();
  });

  return null;
}
