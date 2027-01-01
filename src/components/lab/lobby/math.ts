import * as THREE from "three";
import type { StationSpec, Vec2 } from "./types.ts";

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function distance2(a: Vec2, b: Vec2) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function nearlyFacing(player: Vec2, yaw: number, station: StationSpec) {
  const dx = station.position.x - player.x;
  const dz = station.position.z - player.z;
  const dir = new THREE.Vector2(Math.sin(yaw), -Math.cos(yaw));
  const toStation = new THREE.Vector2(dx, dz).normalize();
  return dir.dot(toStation) > 0.65;
}
