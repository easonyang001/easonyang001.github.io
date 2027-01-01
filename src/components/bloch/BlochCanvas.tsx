import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { Line2 } from "three/examples/jsm/lines/Line2.js";
import type { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { anglesToVector, type BlochVector } from "../../lib/quantum/bloch.ts";
import { labPalette } from "../../lib/viz/labPalette.ts";
import {
  currentVector,
  isSameState,
  trailSegments,
  turnProgress,
  useTurnPlayback,
  type BlochViewProps,
  type NamedState,
  type TrailSegment,
} from "./blochModel.ts";

type Point = [number, number, number];

/** Bloch (x, y, z) to three.js, with z up. A proper rotation, so right-handed turns stay right-handed. */
const toThree = ([x, y, z]: BlochVector, scale = 1): Point => [x * scale, z * scale, -y * scale];

// +X points at the viewer and a little left, +Y to the right, |0⟩ up.
const HOME = new THREE.Vector3(...toThree([3.1, 2.05, 1.6]));
const UP = new THREE.Vector3(0, 1, 0);
const KEY_TURN = Math.PI / 12;

// Lines on the surface sit just outside the sphere mesh. The mesh is drawn
// after them without writing depth, so it dims only the lines behind it.
const ON_SURFACE = 1.006;
const SPHERE_ORDER = 1;
const ARROW_ORDER = 2;

const sphereShader = {
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vView = normalize(-view.xyz);
      gl_Position = projectionMatrix * view;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 body;
    uniform vec3 rim;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 3.0);
      gl_FragColor = vec4(mix(body, rim, edge), 0.5 + 0.3 * edge);
      #include <colorspace_fragment>
    }
  `,
};

const circle = (point: (a: number) => BlochVector) =>
  Array.from({ length: 129 }, (_, i) => toThree(point((i / 128) * Math.PI * 2), ON_SURFACE));
const GREAT_CIRCLES = [
  circle((a) => [Math.cos(a), Math.sin(a), 0]),
  circle((a) => [Math.cos(a), 0, Math.sin(a)]),
  circle((a) => [0, Math.cos(a), Math.sin(a)]),
];

const AXES: { name?: string; ket: string; end: BlochVector }[] = [
  { ket: "|0⟩", end: [0, 0, 1] },
  { ket: "|1⟩", end: [0, 0, -1] },
  { name: "X", ket: "|+⟩", end: [1, 0, 0] },
  { name: "Y", ket: "|+i⟩", end: [0, 1, 0] },
];

function Sphere() {
  const uniforms = useMemo(
    () => ({ body: { value: new THREE.Color("#131C31") }, rim: { value: new THREE.Color(labPalette.rejected) } }),
    [],
  );
  return (
    <>
      <mesh renderOrder={SPHERE_ORDER}>
        <sphereGeometry args={[1, 64, 48]} />
        <shaderMaterial args={[{ ...sphereShader, uniforms, transparent: true, depthWrite: false }]} />
      </mesh>
      {GREAT_CIRCLES.map((points, i) => (
        <Line key={i} points={points} color={labPalette.rejected} lineWidth={1} transparent opacity={0.45} />
      ))}
      {AXES.slice(1).map(({ ket, end }) => (
        <Line
          key={ket}
          points={[toThree(end, -1.15), toThree(end, 1.15)]}
          color={labPalette.rejected}
          lineWidth={1}
          transparent
          opacity={0.45}
        />
      ))}
    </>
  );
}

/** Mission targets are all on a labelled axis, so the axis label names the target too. */
function AxisLabels({ target }: { target: NamedState | null }) {
  return (
    <>
      {AXES.map(({ name, ket, end }) => {
        const isTarget = target?.label === ket;
        return (
          <Html key={ket} position={toThree(end, 1.32)} center zIndexRange={[5, 0]} className="pointer-events-none">
            <span
              className={`whitespace-nowrap font-mono text-[12px] ${isTarget ? "text-text-primary" : "text-text-secondary"}`}
            >
              {isTarget ? "Target" : name} {ket}
            </span>
          </Html>
        );
      })}
    </>
  );
}

function pointAlong(group: THREE.Group, vector: BlochVector) {
  group.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...toThree(vector)).normalize());
}

/** Hollow ring and dashed stem; the state is a solid arrow whose tip lands in the ring. */
function TargetVector({ target, reached }: { target: NamedState; reached: boolean }) {
  const quaternion = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...toThree(anglesToVector(target)))),
    [target],
  );
  return (
    <group quaternion={quaternion}>
      <Line
        points={[[0, 0, 0], [0, 1, 0]]}
        color={labPalette.target}
        lineWidth={2}
        transparent
        opacity={0.5}
        dashed
        dashSize={0.06}
        gapSize={0.05}
        renderOrder={ARROW_ORDER}
      />
      <mesh position={[0, 1.01, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={ARROW_ORDER}>
        <torusGeometry args={[0.1, 0.011, 12, 48]} />
        <meshBasicMaterial color={labPalette.target} transparent opacity={reached ? 1 : 0.7} />
      </mesh>
    </group>
  );
}

const TRAIL_DIM = new THREE.Color("#1E293B");
const TRAIL_LIT = new THREE.Color(labPalette.categoryA);

function Trail({ segment, lineRef }: { segment: TrailSegment; lineRef?: React.Ref<Line2 | LineSegments2> }) {
  const points = useMemo(() => segment.points.map((p) => toThree(p, ON_SURFACE * 1.006)), [segment]);
  const colors = useMemo(
    () => segment.strength.map((t) => TRAIL_DIM.clone().lerp(TRAIL_LIT, t)),
    [segment],
  );
  return (
    <>
      <Line ref={lineRef} points={points} vertexColors={colors} color="white" lineWidth={3.5} transparent />
      <mesh position={points[0]}>
        <sphereGeometry args={[0.026, 16, 12]} />
        <meshBasicMaterial color={labPalette.rejected} />
      </mesh>
    </>
  );
}

function Scene({ state, turns, target, clock }: BlochViewProps) {
  const invalidate = useThree((three) => three.invalidate);
  const arrow = useRef<THREE.Group>(null);
  const newestLine = useRef<Line2 | LineSegments2>(null);
  const segments = useMemo(() => trailSegments(turns), [turns]);
  const newest = turns[turns.length - 1];

  useTurnPlayback(clock, turns);
  // The canvas draws on demand: only while a turn plays or the view is dragged.
  useEffect(() => clock.subscribe(() => invalidate()), [clock, invalidate]);

  useFrame(() => {
    if (arrow.current) pointAlong(arrow.current, currentVector({ state, turns, clock }));
    if (newestLine.current && newest?.moves) {
      const count = segments[segments.length - 1].points.length - 1;
      newestLine.current.geometry.instanceCount = Math.floor(count * turnProgress(clock));
    }
  });

  return (
    <>
      <Sphere />
      <AxisLabels target={target} />
      {segments.map((segment, i) => (
        <Trail key={segment.id} segment={segment} lineRef={i === segments.length - 1 ? newestLine : undefined} />
      ))}
      {newest && (
        <Line
          points={[toThree(newest.axis, -1.2), toThree(newest.axis, 1.2)]}
          color={labPalette.categoryB}
          lineWidth={1.5}
          transparent
          dashed
          dashSize={0.05}
          gapSize={0.05}
          renderOrder={ARROW_ORDER}
        />
      )}
      {target && <TargetVector target={target} reached={isSameState(state, target)} />}
      <group ref={arrow}>
        <Line
          points={[[0, 0, 0], [0, 0.9, 0]]}
          color={labPalette.categoryA}
          lineWidth={3}
          transparent
          renderOrder={ARROW_ORDER}
        />
        <mesh position={[0, 0.93, 0]} renderOrder={ARROW_ORDER}>
          <coneGeometry args={[0.05, 0.14, 20]} />
          <meshBasicMaterial color={labPalette.categoryA} transparent />
        </mesh>
      </group>
    </>
  );
}

/** Keyboard version of dragging the view. */
function turnView(controls: { object: THREE.Camera; update: () => void }, key: string) {
  const { position } = controls.object;
  if (key === "Home") {
    position.copy(HOME);
  } else {
    const view = new THREE.Spherical().setFromVector3(position);
    if (key === "ArrowLeft") view.theta -= KEY_TURN;
    if (key === "ArrowRight") view.theta += KEY_TURN;
    if (key === "ArrowUp") view.phi -= KEY_TURN;
    if (key === "ArrowDown") view.phi += KEY_TURN;
    view.phi = THREE.MathUtils.clamp(view.phi, 0.01, Math.PI - 0.01);
    position.setFromSpherical(view);
  }
  controls.update();
}

const VIEW_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"];

/** The 3D view. Loaded lazily: this is the only Bloch module that imports three.js. */
export default function BlochCanvas(props: BlochViewProps) {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!controls.current || !VIEW_KEYS.includes(event.key)) return;
    event.preventDefault();
    turnView(controls.current, event.key);
  };

  return (
    <div
      tabIndex={0}
      role="group"
      aria-label="Bloch sphere view. Arrow keys turn it, Home resets it."
      onKeyDown={onKeyDown}
      className="h-full w-full rounded-lg outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      <Canvas flat frameloop="demand" dpr={[1, 2]} camera={{ position: HOME.toArray(), fov: 40 }} aria-hidden="true">
        <Scene {...props} />
        <OrbitControls ref={controls} enableDamping={false} enablePan={false} minDistance={3} maxDistance={8} />
      </Canvas>
    </div>
  );
}
