import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useReducedMotion } from "framer-motion";
import { canMoveTo } from "./collision.ts";
import { createLobbyActions } from "./lobbyActions.ts";
import { lobbyOwnsKey } from "./lobbyKeys.ts";
import { clamp, distance2, lerp, nearlyFacing } from "./math.ts";
import { advanceBellShots, advanceWorld, bellTotalShots, createEventFlags } from "./simulation.ts";
import { STATIONS } from "./stations.ts";
import { BELL_TASK_STORAGE_KEY, EMERGENCY_STATE_STORAGE_KEY, createBellTaskState, createWorldState, loadWorldState } from "./worldState.ts";
import type { FocusId, NearestStation, Proximity, StationId, StationSpec, Vec2, WorldState } from "./types.ts";

/** Saved world, but always opening on the room rather than a paused or zoomed-in view. */
const loadLobbyState = (): WorldState => ({
  ...loadWorldState(),
  focus: null,
  paused: false,
  overviewOpen: false,
  cameraMode: "walk",
});

/**
 * Player movement, look, fullscreen/pointer lock and world state for the LAB01 scene.
 * `embedded` is for the lab as part of a longer page: it skips the boot overlay
 * and takes keys only while the stage has focus or the visitor is inside.
 */
export function useLobbyGame({ embedded = false }: { embedded?: boolean } = {}) {
  const reduceMotion = useReducedMotion();
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const velocityRef = useRef<Vec2>({ x: 0, z: 0 });
  const lookVelocityRef = useRef({ x: 0, y: 0 });
  const turnRef = useRef({ left: false, right: false });
  const dragRef = useRef({ active: false, pointerId: -1, lastX: 0, lastY: 0 });
  const jumpRef = useRef({ height: 0, velocity: 0 });
  const playerRef = useRef<Vec2>({ x: 0, z: 3.45 });
  const lookRef = useRef({ x: 0, y: -0.04 });
  const focusRef = useRef<FocusId>(null);
  const enteredAtRef = useRef<number | null>(null);
  const storyStartedRef = useRef(false);
  const eventFlagsRef = useRef(createEventFlags());

  const [player, setPlayer] = useState<Vec2>(playerRef.current);
  const [look, setLook] = useState(lookRef.current);
  const [jumpHeight, setJumpHeight] = useState(0);
  const [state, setState] = useState<WorldState>(embedded ? loadLobbyState : loadWorldState);
  const [introVisible, setIntroVisible] = useState(!embedded);
  const [bootLine, setBootLine] = useState("SYSTEM ACCESS GRANTED");
  const [enteredLab, setEnteredLab] = useState(false);
  const [fullscreenLocked, setFullscreenLocked] = useState(false);
  const fullscreenPendingRef = useRef(false);

  const { startThermalAnomaly, ...actions } = createLobbyActions(setState);

  const yaw = look.x;
  const pitch = clamp(look.y, -0.45, 0.35);

  const nearest = useMemo<NearestStation>(() => {
    let station: StationSpec | null = null;
    let best = Infinity;
    for (const item of STATIONS) {
      const d = distance2(player, item.position);
      if (d < best) {
        best = d;
        station = item;
      }
    }
    const ready = !!station && best < 1.05 && nearlyFacing(player, yaw, station);
    let proximity: Proximity = "far";
    if (best < 0.95) proximity = "ready";
    else if (best < 3.2) proximity = "discover";
    if (state.focus) proximity = "focused";
    return { station, proximity, ready };
  }, [player, state.focus, yaw]);

  useEffect(() => {
    const bootTimer = window.setTimeout(() => setBootLine("APPROACH THE MACHINE"), reduceMotion ? 0 : 900);
    const introTimer = window.setTimeout(() => setIntroVisible(false), reduceMotion ? 0 : 2200);
    return () => {
      window.clearTimeout(bootTimer);
      window.clearTimeout(introTimer);
    };
  }, [reduceMotion]);

  useEffect(() => {
    focusRef.current = state.focus;
  }, [state.focus]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(BELL_TASK_STORAGE_KEY, JSON.stringify(state.bellTask));
    window.dispatchEvent(new Event("mrama:lab-learning"));
  }, [state.bellTask]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(EMERGENCY_STATE_STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  useEffect(() => {
    if (!enteredLab || storyStartedRef.current) return;
    enteredAtRef.current = performance.now();
    const timer = window.setTimeout(() => {
      startThermalAnomaly();
      storyStartedRef.current = true;
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [enteredLab]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;
      setState((current) => advanceWorld(current, dt, eventFlagsRef.current));
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (state.bellTask.step !== "RUNNING" || state.experimentSelected !== "bell" || !state.experimentRunning) return;

    const totalShots = bellTotalShots(state.bellTask.experiment.selectedShots);
    const batchSize = 32;
    const timer = window.setInterval(() => {
      setState((current) => advanceBellShots(current, totalShots, batchSize));
    }, 75);

    return () => window.clearInterval(timer);
  }, [state.experimentRunning, state.experimentSelected, state.bellTask.step, state.bellTask.experiment.selectedShots]);

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      if (!enteredLab || state.paused || focusRef.current) return;
      if (document.pointerLockElement !== sceneRef.current) return;

      lookVelocityRef.current.x += event.movementX * 0.002352;
      lookVelocityRef.current.y += -event.movementY * 0.001344;
    };

    document.addEventListener("mousemove", onMouseMove);
    return () => document.removeEventListener("mousemove", onMouseMove);
  }, [enteredLab, state.paused]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (document.fullscreenElement === sceneRef.current) {
        if (fullscreenPendingRef.current) {
          fullscreenPendingRef.current = false;
          sceneRef.current?.requestPointerLock?.();
        }
        return;
      }

      if (!document.fullscreenElement && enteredLab) {
        if (document.pointerLockElement === sceneRef.current) {
          document.exitPointerLock?.();
        }
        fullscreenPendingRef.current = false;
        setFullscreenLocked(true);
      }
    };

    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [enteredLab]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (embedded) {
        const scene = sceneRef.current;
        const target = event.target instanceof Element ? event.target : null;
        const owned = lobbyOwnsKey(event.key, {
          engaged: !!scene && (document.pointerLockElement === scene || document.fullscreenElement === scene),
          focusInside: !!scene && !!target && scene.contains(target),
          onControl: !!target?.closest("button, a, input"),
          modified: event.ctrlKey || event.altKey || event.metaKey,
        });
        if (!owned) return;
      }
      const key = event.key.toLowerCase();
      if (
        ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "tab", "escape", "e", "r"].includes(key) ||
        event.code === "Space"
      ) {
        event.preventDefault();
      }
      if (key === "tab") {
        setState((current) => ({ ...current, overviewOpen: !current.overviewOpen }));
        return;
      }
      if (key === "escape") {
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        if (document.fullscreenElement) {
          void document.exitFullscreen?.();
        }
        setState((current) => (current.focus ? { ...current, focus: null } : { ...current, paused: !current.paused }));
        return;
      }
      if (key === "r") {
        setState((current) => (current.focus ? { ...current, focus: null } : current));
        return;
      }
      if (key === "arrowleft") {
        turnRef.current.left = true;
      }
      if (key === "arrowright") {
        turnRef.current.right = true;
      }
      keysRef.current[key] = true;
      if (event.code === "Space") {
        keysRef.current.space = true;
      }
      if (key === "e") {
        interact();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current[event.key.toLowerCase()] = false;
      if (event.key.toLowerCase() === "arrowleft") {
        turnRef.current.left = false;
      }
      if (event.key.toLowerCase() === "arrowright") {
        turnRef.current.right = false;
      }
      if (event.code === "Space") {
        keysRef.current.space = false;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      if (!state.paused && !focusRef.current) {
        const turnDirection = (turnRef.current.right ? 1 : 0) - (turnRef.current.left ? 1 : 0);
        if (turnDirection !== 0) {
          lookRef.current = {
            x: lookRef.current.x + turnDirection * 1.8 * dt,
            y: lookRef.current.y,
          };
        }
        lookRef.current = {
          x: lookRef.current.x + lookVelocityRef.current.x * dt,
          y: clamp(lookRef.current.y + lookVelocityRef.current.y * dt, -0.45, 0.35),
        };
        lookVelocityRef.current.x *= Math.exp(-7.5 * dt);
        lookVelocityRef.current.y *= Math.exp(-7.5 * dt);
        setLook(lookRef.current);

        if (keysRef.current.space && jumpRef.current.height <= 0.001) {
          jumpRef.current.velocity = 5.5;
        }
        jumpRef.current.velocity -= 13.5 * dt;
        jumpRef.current.height = Math.max(0, jumpRef.current.height + jumpRef.current.velocity * dt);
        if (jumpRef.current.height === 0) {
          jumpRef.current.velocity = 0;
        }
        setJumpHeight(jumpRef.current.height);

        const forward = (keysRef.current["w"] ? 1 : 0) - (keysRef.current["s"] ? 1 : 0);
        const strafe = (keysRef.current["d"] ? 1 : 0) - (keysRef.current["a"] ? 1 : 0);
        const fwdX = Math.sin(yaw);
        const fwdZ = -Math.cos(yaw);
        const rightX = Math.cos(yaw);
        const rightZ = Math.sin(yaw);
        const desiredX = (fwdX * forward + rightX * strafe) * 5.8;
        const desiredZ = (fwdZ * forward + rightZ * strafe) * 5.8;
        velocityRef.current.x = lerp(velocityRef.current.x, desiredX, 1 - Math.exp(-14 * dt));
        velocityRef.current.z = lerp(velocityRef.current.z, desiredZ, 1 - Math.exp(-14 * dt));
        velocityRef.current.x *= Math.exp(-0.55 * dt);
        velocityRef.current.z *= Math.exp(-0.55 * dt);

        const nextX = playerRef.current.x + velocityRef.current.x * dt;
        const nextZ = playerRef.current.z + velocityRef.current.z * dt;

        const nextPlayerX = canMoveTo({ x: nextX, z: playerRef.current.z }, state.qpuDoorOpen) ? nextX : playerRef.current.x;
        const nextPlayerZ = canMoveTo({ x: nextPlayerX, z: nextZ }, state.qpuDoorOpen) ? nextZ : playerRef.current.z;

        if (nextPlayerX !== playerRef.current.x || nextPlayerZ !== playerRef.current.z) {
          playerRef.current = { x: nextPlayerX, z: nextPlayerZ };
          setPlayer(playerRef.current);
        }
      } else {
        lookVelocityRef.current.x = 0;
        lookVelocityRef.current.y = 0;
        if (jumpRef.current.height !== 0) {
          jumpRef.current.height = 0;
          jumpRef.current.velocity = 0;
          setJumpHeight(0);
        }
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [state.paused, yaw]);

  function setFocus(next: FocusId) {
    setState((current) => ({ ...current, focus: next }));
    focusRef.current = next;
  }

  function enterLab() {
    setEnteredLab(true);
    playerRef.current = { x: 0, z: 3.45 };
    lookRef.current = { x: 0, y: -0.04 };
    lookVelocityRef.current = { x: 0, y: 0 };
    velocityRef.current = { x: 0, z: 0 };
    jumpRef.current = { height: 0, velocity: 0 };
    dragRef.current = { active: false, pointerId: -1, lastX: 0, lastY: 0 };
    setPlayer(playerRef.current);
    setLook(lookRef.current);
    setJumpHeight(0);
    setState((current) => ({ ...current, paused: false }));
    setIntroVisible(false);
    if (!fullscreenLocked) {
      fullscreenPendingRef.current = true;
      void sceneRef.current?.requestFullscreen?.().catch(() => {
        fullscreenPendingRef.current = false;
        sceneRef.current?.requestPointerLock?.();
      });
    } else {
      sceneRef.current?.requestPointerLock?.();
    }
  }

  function requestFullscreenMode() {
    if (!enteredLab) {
      enterLab();
      return;
    }

    setState((current) => ({ ...current, paused: false }));
    setFullscreenLocked(false);
    fullscreenPendingRef.current = true;
    void sceneRef.current?.requestFullscreen?.().catch(() => {
      fullscreenPendingRef.current = false;
      sceneRef.current?.requestPointerLock?.();
    });
  }

  function beginLookDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!enteredLab) {
      enterLab();
    }

    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
    };

    if (event.pointerType === "mouse" && !fullscreenLocked) {
      sceneRef.current?.requestPointerLock?.();
    }
  }

  function updateLookFromPointerDelta(dx: number, dy: number) {
    lookRef.current = {
      x: lookRef.current.x + dx * 0.0132,
      y: clamp(lookRef.current.y - dy * 0.009, -0.45, 0.35),
    };
    lookVelocityRef.current.x = dx * 0.048;
    lookVelocityRef.current.y = -dy * 0.03;
    setLook(lookRef.current);
  }

  function updateLookDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active || dragRef.current.pointerId !== event.pointerId) return;
    const dx = event.clientX - dragRef.current.lastX;
    const dy = event.clientY - dragRef.current.lastY;
    dragRef.current.lastX = event.clientX;
    dragRef.current.lastY = event.clientY;
    updateLookFromPointerDelta(dx, dy);
  }

  function updateLookHover(event: ReactMouseEvent<HTMLDivElement>) {
    if (!enteredLab || state.paused || focusRef.current) return;
    if (dragRef.current.active) return;
    const dx = event.movementX;
    const dy = event.movementY;
    if (dx === 0 && dy === 0) return;
    updateLookFromPointerDelta(dx, dy);
  }

  function endLookDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragRef.current.pointerId !== event.pointerId) return;
    dragRef.current.active = false;
  }

  function interact() {
    if (state.paused) return;
    const current = nearest.station;
    if (!current) return;

    if (current.id === "qpu") {
      if (!state.qpuLatchReleased) {
        setState((currentState) => ({
          ...currentState,
          qpuLatchReleased: true,
          qpuDoorOpen: true,
          storyAct: currentState.storyAct === "ANOMALY" ? "DIAGNOSIS" : currentState.storyAct,
          focus: null,
        }));
        return;
      }
      if (!state.qpuDoorOpen) {
        setState((currentState) => ({
          ...currentState,
          qpuDoorOpen: true,
          storyAct: currentState.storyAct === "ANOMALY" ? "DIAGNOSIS" : currentState.storyAct,
          focus: null,
        }));
        return;
      }
      setFocus("qpu");
      if (state.storyAct === "ANOMALY") {
        setState((currentState) => ({ ...currentState, storyAct: "DIAGNOSIS" }));
      }
      return;
    }

    if (current.id === "console") {
      setState((currentState) => ({ ...currentState, systemTested: true, focus: "console", paused: false }));
      return;
    }

    if (current.id === "control") {
      setState((currentState) => ({ ...currentState, focus: "control", storyAct: currentState.storyAct === "ANOMALY" ? "DIAGNOSIS" : currentState.storyAct }));
      return;
    }

    if (current.id === "optical") {
      setState((currentState) => ({ ...currentState, opticalAligned: true, focus: "optical", storyAct: currentState.storyAct === "ANOMALY" ? "DIAGNOSIS" : currentState.storyAct }));
      return;
    }

    if (current.id === "readout") {
      setState((currentState) => ({ ...currentState, readoutArmed: true, focus: "readout", storyAct: currentState.storyAct === "VALIDATION" ? "VALIDATION" : currentState.storyAct }));
    }
  }

  function stepForward() {
    if (!enteredLab) {
      enterLab();
    } else {
      playerRef.current = { x: playerRef.current.x, z: clamp(playerRef.current.z - 0.8, -4, 4) };
      setPlayer(playerRef.current);
    }
  }

  function toggleOverview() {
    setState((current) => ({ ...current, overviewOpen: !current.overviewOpen }));
  }

  function goToStation(id: StationId) {
    if (!enteredLab) {
      enterLab();
    }
    setFocus(id);
  }

  function openQpu() {
    if (!enteredLab) {
      enterLab();
    }
    setState((current) => ({ ...current, qpuLatchReleased: true, qpuDoorOpen: true, focus: "qpu" }));
  }

  function runSystemTest() {
    if (!enteredLab) {
      enterLab();
    }
    setState((current) => ({ ...current, systemTested: true, focus: "console", paused: false }));
  }

  function resetLab() {
    playerRef.current = { x: 0, z: 3.45 };
    lookRef.current = { x: 0, y: -0.04 };
    lookVelocityRef.current = { x: 0, y: 0 };
    velocityRef.current = { x: 0, z: 0 };
    jumpRef.current = { height: 0, velocity: 0 };
    dragRef.current = { active: false, pointerId: -1, lastX: 0, lastY: 0 };
    turnRef.current = { left: false, right: false };
    eventFlagsRef.current = createEventFlags();
    storyStartedRef.current = false;
    enteredAtRef.current = null;
    setPlayer(playerRef.current);
    setLook(lookRef.current);
    setJumpHeight(0);
    setFocus(null);
    setEnteredLab(false);
    setState({
      ...createWorldState(),
      bellTask: createBellTaskState(),
      logs: [],
      emergencyActive: false,
      emergencyResponse: null,
      storyAct: "NORMAL",
      lightingMode: "normal",
      mystery: { unknownJobVisible: false, unknownJobId: "#8393" },
      control: {
        clockLocked: true,
        channels: { "CH-00": "idle", "CH-01": "idle", "CH-02": "idle", "CH-03": "idle" },
        pulseQueue: [
          { id: "#8391", channel: "CH-00", label: "H(Q0)", status: "complete" },
          { id: "#8392", channel: "CH-01", label: "CNOT(Q0,Q1)", status: "complete" },
          { id: "#8393", channel: "CH-02", label: "continuous-drive", status: "active" },
          { id: "#8394", channel: "CH-02", label: "unknown", status: "queued" },
          { id: "#8395", channel: "CH-02", label: "unknown", status: "queued" },
        ],
      },
      readout: { ready: true, fidelity: 0.975, buffer: 0 },
      experiment: { circuit: ["H", "CNOT"], shotsRequested: 1024, shotsCompleted: 0, jobState: "idle", result: null },
    });
  }

  return {
    ...actions,
    sceneRef,
    state,
    player,
    yaw,
    pitch,
    jumpHeight,
    nearest,
    introVisible,
    bootLine,
    enteredLab,
    fullscreenLocked,
    setFocus,
    enterLab,
    requestFullscreenMode,
    beginLookDrag,
    updateLookDrag,
    updateLookHover,
    endLookDrag,
    interact,
    stepForward,
    toggleOverview,
    goToStation,
    openQpu,
    runSystemTest,
    resetLab,
  };
}

export type LobbyGame = ReturnType<typeof useLobbyGame>;
