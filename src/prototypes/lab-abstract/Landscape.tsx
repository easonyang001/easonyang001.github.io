import { useMemo, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { energy, unsettled } from "./model.ts";
import type { Clock } from "./Scene.tsx";

export const LANDSCAPE_Y = -1.7;
const WIDTH = 34;
const DEPTH = 24;

const vertexShader = /* glsl */ `
  attribute float height;
  uniform float rise;
  varying float vHeight;
  varying vec3 vWorld;
  varying vec2 vPlane;
  void main() {
    vHeight = height;
    vPlane = position.xz / vec2(${(WIDTH / 2).toFixed(1)}, ${(DEPTH / 2).toFixed(1)});
    vec4 world = modelMatrix * vec4(position.x, height * rise, position.z, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// Contour lines are drawn in screen space (fwidth), so they stay one pixel
// wide and fade out where they would alias.
const fragmentShader = /* glsl */ `
  uniform vec3 base;
  uniform vec3 line;
  uniform vec3 glow;
  uniform float rise;
  varying float vHeight;
  varying vec3 vWorld;
  varying vec2 vPlane;
  void main() {
    vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    float facet = max(dot(normal, normalize(vec3(-0.5, 0.75, 0.35))), 0.0);
    float depth = smoothstep(0.1, -1.5, vHeight);

    float level = vHeight / 0.17;
    float width = fwidth(level);
    float distance = abs(fract(level - 0.5) - 0.5) / width;
    float contour = (1.0 - smoothstep(0.1, 1.0, distance)) * (1.0 - smoothstep(0.3, 0.9, width));

    vec3 color = base * (0.35 + 1.1 * facet);
    color += glow * depth * depth * 0.075 * rise;
    color += mix(line, glow * 1.25, depth) * contour * (0.2 + 0.45 * depth) * rise;

    // Fade into the page background, not to transparent: a see-through ridge
    // would show the valley behind it.
    float alpha = 1.0 - smoothstep(0.4, 0.95, length(vPlane));
    alpha *= 1.0 - smoothstep(0.3, 0.75, vPlane.y);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb = mix(vec3(2.0, 6.0, 23.0) / 255.0, gl_FragColor.rgb, alpha);
  }
`;

export default function Landscape({ clock }: { clock: RefObject<Clock> }) {
  const geometry = useMemo(() => {
    const plane = new THREE.PlaneGeometry(WIDTH, DEPTH, 180, 126);
    plane.rotateX(-Math.PI / 2);
    const position = plane.attributes.position;
    const heights = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) heights[i] = energy(position.getX(i), position.getZ(i));
    plane.setAttribute("height", new THREE.BufferAttribute(heights, 1));
    return plane;
  }, []);
  const uniforms = useMemo(
    () => ({
      rise: { value: 0 },
      base: { value: new THREE.Color("#0F172A") },
      line: { value: new THREE.Color("#64748B") },
      glow: { value: new THREE.Color("#8B5CF6") },
    }),
    [],
  );
  useFrame(() => {
    uniforms.rise.value = 1 - unsettled(clock.current!.settle);
  });
  return (
    <mesh geometry={geometry} position-y={LANDSCAPE_Y} renderOrder={-1} frustumCulled={false}>
      <shaderMaterial args={[{ uniforms, vertexShader, fragmentShader }]} />
    </mesh>
  );
}
