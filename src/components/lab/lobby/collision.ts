import { ROOM } from "./stations.ts";
import type { Vec2 } from "./types.ts";

export function canMoveTo(next: Vec2, qpuDoorOpen: boolean) {
  const margin = 0.14;
  const bounds = {
    minX: -ROOM.width / 2 + margin,
    maxX: ROOM.width / 2 - margin,
    minZ: -ROOM.depth / 2 + margin,
    maxZ: ROOM.depth / 2 - margin,
  };
  if (next.x < bounds.minX || next.x > bounds.maxX || next.z < bounds.minZ || next.z > bounds.maxZ) return false;

  const blocked = [
    { x: -3.8, z: 3.0, xSize: 1.24, zSize: 0.82 },
    { x: -4.5, z: 0.5, xSize: 0.76, zSize: 0.6 },
    { x: -0.2, z: -2.4, xSize: 1.46, zSize: 0.94 },
    { x: 1.9, z: 0.1, xSize: qpuDoorOpen ? 1.14 : 1.42, zSize: 0.9 },
    { x: 4.4, z: -1.8, xSize: 0.76, zSize: 0.64 },
    { x: -2.3, z: -1.1, xSize: 0.48, zSize: 0.34 },
    { x: 3.2, z: 2.3, xSize: 0.58, zSize: 0.42 },
  ];
  for (const item of blocked) {
    if (Math.abs(next.x - item.x) < item.xSize && Math.abs(next.z - item.z) < item.zSize) {
      return false;
    }
  }
  return true;
}
