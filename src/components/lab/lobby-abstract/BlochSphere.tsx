import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import { unsettled, type Clock, type Vec3 } from "./model.ts";

const vertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-view.xyz);
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 rim;
  uniform float lit;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.6);
    gl_FragColor = vec4(mix(rim, vec3(1.0), 0.1 * lit), (0.05 + 0.5 * edge) * (1.0 + 0.9 * lit));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function circle(radius: number, y = 0): Vec3[] {
  return Array.from({ length: 97 }, (_, i) => {
    const a = (i / 96) * Math.PI * 2;
    return [Math.cos(a) * radius, y, Math.sin(a) * radius];
  });
}

interface BlochSphereProps {
  clock: RefObject<Clock>;
  position: Vec3;
  radius: number;
  /** Polar angle of the state from |0>, in radians. */
  theta: number;
  /** Precession rate about z, in rad/s. */
  rate: number;
  /** Brightens the sphere, in step with its station node. */
  active?: boolean;
}

/** One qubit under a constant field along z: the state precesses at fixed theta. */
export default function BlochSphere({ clock, position, radius, theta, rate, active = false }: BlochSphereProps) {
  const group = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const uniforms = useMemo(() => ({ rim: { value: new THREE.Color("#A78BFA") }, lit: { value: 0 } }), []);
  const equator = useMemo(() => circle(1), []);
  const path = useMemo(() => circle(Math.sin(theta), Math.cos(theta)), [theta]);
  const tip = useMemo((): Vec3 => [Math.sin(theta), Math.cos(theta), 0], [theta]);
  const stem = useMemo((): Vec3[] => [[0, 0, 0], tip], [tip]);
  const axis = useMemo((): Vec3[] => [[0, -1.14, 0], [0, 1.14, 0]], []);

  useFrame((_, delta) => {
    const { settle, drift } = clock.current!;
    group.current!.scale.setScalar(radius * Math.max(1 - unsettled(settle), 0.001));
    uniforms.lit.value = THREE.MathUtils.damp(uniforms.lit.value, active ? 1 : 0, 10, delta);
    spin.current!.rotation.y = 0.5 + drift * rate;
  });

  return (
    <group ref={group} position={position}>
      <mesh renderOrder={3}>
        <sphereGeometry args={[1, 64, 48]} />
        <shaderMaterial args={[{ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false }]} />
      </mesh>
      <Line points={equator} color={active ? "#DDD6FE" : "#94A3B8"} lineWidth={1} transparent opacity={active ? 0.9 : 0.55} />
      {/* drei passes extra props to the material too, so rotate a wrapper. */}
      <group rotation-x={Math.PI / 2}>
        <Line points={equator} color="#94A3B8" lineWidth={1} transparent opacity={0.22} />
      </group>
      <group rotation={[Math.PI / 2, 0, Math.PI / 2]}>
        <Line points={equator} color="#94A3B8" lineWidth={1} transparent opacity={0.22} />
      </group>
      <Line points={axis} color="#94A3B8" lineWidth={1} transparent opacity={0.5} />
      <Line points={path} color={active ? "#C4B5FD" : "#A78BFA"} lineWidth={1} transparent opacity={active ? 1 : 0.6} dashed dashSize={0.05} gapSize={0.05} />
      <group ref={spin}>
        <Line points={stem} color="#DDD6FE" lineWidth={2.25} />
        <mesh position={tip}>
          <sphereGeometry args={[0.055, 24, 16]} />
          <meshBasicMaterial color="#F8FAFC" />
        </mesh>
      </group>
    </group>
  );
}
