import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import BlochSphere from "./BlochSphere.tsx";
import Landscape, { LANDSCAPE_Y } from "./Landscape.tsx";
import { energy, lattice, nodePosition, unsettled, type Vec3 } from "./model.ts";

/** Seconds since load, and seconds of idle motion (held while a node is active). */
export interface Clock {
  settle: number;
  drift: number;
}

export interface SceneProps {
  active: number | null;
  /** Freezes idle motion: reduced motion, or the pause button. */
  still: boolean;
  reduced: boolean;
  /** HTML station anchors, moved to follow their nodes. */
  anchors: RefObject<(HTMLElement | null)[]>;
  onReady: () => void;
}

const { nodes, edges, stationNodes } = lattice;
const stationOf = new Map(stationNodes.map((node, station) => [node, station]));

const BLOCH_A = { position: [2.0, 5.75, -1.6] as Vec3, radius: 1.3, theta: 0.95, rate: 0.32 };
const BLOCH_B = { position: [7.3, 4.55, -0.8] as Vec3, radius: 0.72, theta: Math.PI / 2, rate: 0.2 };

const COLOR_UP = new THREE.Color("#A9B6C8");
const COLOR_DOWN = new THREE.Color("#475569");
const COLOR_STATION = new THREE.Color("#8B5CF6");
const COLOR_ACTIVE = new THREE.Color("#DDD6FE");
const CAMERA: Vec3 = [0, 10.6, 23.4];

type SegmentLine = { geometry: THREE.BufferGeometry; material: THREE.Material };

/** Soft round falloff for the halo behind each station node. */
function haloTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,255,255,0.75)");
  gradient.addColorStop(0.3, "rgba(255,255,255,0.22)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function Lattice({ clock, active, reduced, anchors }: Pick<SceneProps, "active" | "reduced" | "anchors"> & { clock: RefObject<Clock> }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const couplers = useRef<SegmentLine>(null);
  const activeCouplers = useRef<SegmentLine>(null);
  const group = useRef<THREE.Group>(null);
  const halos = useRef<(THREE.Sprite | null)[]>([]);
  const emphasis = useRef(stationNodes.map(() => 0));
  const texture = useMemo(haloTexture, []);
  const positions = useMemo(() => new Float32Array(nodes.length * 3), []);
  const scratch = useMemo(() => ({ matrix: new THREE.Matrix4(), color: new THREE.Color(), point: new THREE.Vector3() }), []);
  const edgePoints = useMemo(() => edges.flatMap(([a, b]): Vec3[] => [nodes[a].rest, nodes[b].rest]), []);
  // At most three couplers meet at a sheet node, plus one vertical coupler.
  const activeEdges = useMemo(
    () => (active === null ? [] : edges.filter((edge) => edge.includes(stationNodes[active]))),
    [active],
  );
  const activePoints = useMemo((): Vec3[] => Array.from({ length: 8 }, () => [0, 0, 0]), []);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(({ camera, size }, delta) => {
    const { settle, drift } = clock.current!;
    const { matrix, color, point } = scratch;
    const order = 1 - unsettled(settle);

    nodes.forEach((node, i) => {
      nodePosition(i, settle, drift, positions, i * 3);
      const station = stationOf.get(i);
      let radius = 0.07;
      if (station === undefined) {
        color.copy(node.spin === 1 ? COLOR_UP : COLOR_DOWN);
      } else {
        const target = station === active ? 1 : 0;
        const e = reduced ? target : THREE.MathUtils.damp(emphasis.current[station], target, 10, delta);
        emphasis.current[station] = e;
        color.lerpColors(COLOR_STATION, COLOR_ACTIVE, e);
        radius = 0.17 + 0.05 * e;
        const halo = halos.current[station];
        if (halo) {
          halo.position.fromArray(positions, i * 3);
          halo.scale.setScalar(1.25 + 0.9 * e);
          halo.material.opacity = (0.42 + 0.4 * e) * order;
        }
      }
      matrix.makeScale(radius, radius, radius).setPosition(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      mesh.current!.setMatrixAt(i, matrix);
      mesh.current!.setColorAt(i, color);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.instanceColor!.needsUpdate = true;

    const writeSegments = (line: SegmentLine, list: [number, number][], capacity: number) => {
      const buffer = (line.geometry.attributes.instanceStart as THREE.InterleavedBufferAttribute).data;
      const array = buffer.array as Float32Array;
      for (let s = 0; s < capacity; s++) {
        const edge = list[s];
        for (let end = 0; end < 2; end++) {
          for (let axis = 0; axis < 3; axis++) {
            array[s * 6 + end * 3 + axis] = edge ? positions[edge[end] * 3 + axis] : 0;
          }
        }
      }
      buffer.needsUpdate = true;
    };
    writeSegments(couplers.current!, edges, edges.length);
    writeSegments(activeCouplers.current!, activeEdges, 4);

    group.current!.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    stationNodes.forEach((index, station) => {
      const anchor = anchors.current?.[station];
      if (!anchor) return;
      point.fromArray(positions, index * 3).applyMatrix4(group.current!.matrixWorld).project(camera);
      anchor.style.transform = `translate(${((point.x + 1) / 2) * size.width}px, ${((1 - point.y) / 2) * size.height}px)`;
    });
  });

  return (
    <group ref={group}>
      <instancedMesh ref={mesh} args={[undefined, undefined, nodes.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshStandardMaterial roughness={0.42} metalness={0.05} />
      </instancedMesh>
      <Line
        ref={couplers as never}
        points={edgePoints}
        segments
        color="#7C8BA3"
        lineWidth={1}
        transparent
        opacity={0.55}
        fog
        frustumCulled={false}
      />
      <Line
        ref={activeCouplers as never}
        points={activePoints}
        segments
        visible={active !== null}
        color="#C4B5FD"
        lineWidth={2}
        frustumCulled={false}
      />
      {stationNodes.map((node, station) => (
        <sprite key={node} ref={(sprite) => { halos.current[station] = sprite; }} renderOrder={2}>
          <spriteMaterial map={texture} color="#8B5CF6" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
    </group>
  );
}

/** Dashed plumb line from a station to the bottom of its valley. */
function Plumb({ node, active }: { node: number; active: boolean }) {
  const [x, y, z] = nodes[node].rest;
  const floor = LANDSCAPE_Y + energy(x, z) + 0.03;
  const drop = useMemo((): Vec3[] => [[x, y - 0.25, z], [x, floor, z]], [x, y, z, floor]);
  const ring = useMemo(
    () => Array.from({ length: 49 }, (_, i): Vec3 => {
      const a = (i / 48) * Math.PI * 2;
      return [x + 0.2 * Math.cos(a), floor, z + 0.2 * Math.sin(a)];
    }),
    [x, z, floor],
  );
  return (
    <>
      <Line points={drop} color="#A78BFA" lineWidth={1} transparent opacity={active ? 0.95 : 0.4} dashed dashSize={0.09} gapSize={0.09} />
      <Line points={ring} color="#A78BFA" lineWidth={active ? 2 : 1.25} transparent opacity={active ? 1 : 0.6} />
    </>
  );
}

/** Leader lines: each Bloch sphere is a magnified view of one lattice qubit. */
function Leader({ from, sphere }: { from: Vec3; sphere: { position: Vec3; radius: number } }) {
  const points = useMemo(() => {
    const start = new THREE.Vector3(...from);
    const centre = new THREE.Vector3(...sphere.position);
    const end = centre.clone().add(start.clone().sub(centre).setLength(sphere.radius));
    return [start, end];
  }, [from, sphere]);
  return <Line points={points} color="#94A3B8" lineWidth={1} transparent opacity={0.4} />;
}

function nearestNode(x: number, z: number): Vec3 {
  return nodes.reduce((best, node) => {
    const d = (p: Vec3) => Math.hypot(p[0] - x, p[2] - z) - p[1] * 0.2;
    return d(node.rest) < d(best) ? node.rest : best;
  }, nodes[0].rest);
}
const LEADER_A = nearestNode(BLOCH_A.position[0], BLOCH_A.position[2]);
const LEADER_B = nearestNode(BLOCH_B.position[0] - 0.8, BLOCH_B.position[2]);

function World(props: SceneProps) {
  const { active, still, reduced, onReady } = props;
  const clock = useRef<Clock>({ settle: reduced ? 100 : 0, drift: 0 });
  const speed = useRef(1);
  const pivot = useRef<THREE.Group>(null);
  const details = useRef<THREE.Group>(null);
  const announced = useRef(false);
  const parallax = useRef({ x: 0, y: 0 });
  const invalidate = useThree((state) => state.invalidate);
  const aspect = useThree((state) => state.size.width / state.size.height);
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => invalidate(), [active, still, reduced, invalidate]);
  useEffect(() => {
    // Listen on the window: the HTML anchors sit above the canvas.
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.current = { x: (event.clientX / innerWidth) * 2 - 1, y: (event.clientY / innerHeight) * 2 - 1 };
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  // Runs before the children's callbacks, so they all read the same time.
  useFrame(({ camera }, rawDelta) => {
    const delta = Math.min(rawDelta, 1 / 20);
    const now = clock.current;
    if (reduced) now.settle = 100;
    else now.settle += delta;
    // Idle motion eases to a stop while a station is being read.
    speed.current = THREE.MathUtils.damp(speed.current, still || active !== null ? 0 : 1, 4, delta);
    if (!still) now.drift += delta * speed.current * (1 - unsettled(now.settle));

    pivot.current!.rotation.y = -0.1 + 0.16 * Math.sin(now.drift * 0.07);
    details.current!.visible = now.settle > 1.3;

    const p = parallax.current;
    p.x = still ? 0 : THREE.MathUtils.damp(p.x, pointer.current.x, 2.5, delta);
    p.y = still ? 0 : THREE.MathUtils.damp(p.y, pointer.current.y, 2.5, delta);
    // Narrow screens step back so the whole sheet stays in frame.
    const distance = Math.max(1, 1.5 / aspect);
    camera.position.set(CAMERA[0] + p.x * 0.7, (CAMERA[1] - p.y * 0.35) * distance, CAMERA[2] * distance);
    camera.lookAt(0, 1.9, 0);

    if (!announced.current) {
      announced.current = true;
      onReady();
    }
  }, -1);

  return (
    <>
      <fog attach="fog" args={["#020617", 21, 37]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[-6, 10, 6]} intensity={2.6} />
      <directionalLight position={[8, 3, -8]} intensity={1.6} color="#8B5CF6" />
      <group ref={pivot} position-x={aspect > 1.2 ? 1.3 : 0}>
        <Landscape clock={clock} />
        <Lattice clock={clock} active={active} reduced={reduced} anchors={props.anchors} />
        <BlochSphere clock={clock} {...BLOCH_A} />
        <BlochSphere clock={clock} {...BLOCH_B} />
        <group ref={details} visible={false}>
          {stationNodes.map((node, station) => (
            <Plumb key={node} node={node} active={active === station} />
          ))}
          <Leader from={LEADER_A} sphere={BLOCH_A} />
          <Leader from={LEADER_B} sphere={BLOCH_B} />
        </group>
      </group>
    </>
  );
}

export default function Scene(props: SceneProps & { visible: boolean }) {
  const { visible, ...world } = props;
  return (
    <Canvas
      aria-hidden
      dpr={[1, 2]}
      frameloop={!visible ? "never" : props.still ? "demand" : "always"}
      camera={{ position: CAMERA, fov: 32, near: 1, far: 60 }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
      style={{ pointerEvents: "none" }}
    >
      <World {...world} />
    </Canvas>
  );
}
