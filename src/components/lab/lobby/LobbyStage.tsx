import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { LobbyHud } from "./hud/LobbyHud.tsx";
import { LabRoom } from "./scene/LabRoom.tsx";
import type { LobbyGame } from "./useLobbyGame.ts";

const FRAME = "mt-6 h-[78vh] min-h-[760px] rounded-[28px] border border-white/10";
/** Where CameraRig settles for a player at the entrance, so the view opens still. */
const RESTING_CAMERA = { position: [0, 2.15, 7.3], fov: 58 } satisfies { position: [number, number, number]; fov: number };

/** Reports the second frame: by then the first one has compiled and drawn. */
function DrawnSignal({ onDrawn }: { onDrawn: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 2) onDrawn();
  });
  return null;
}

/** The framed 3D viewport: canvas, look/drag input surface and HUD. */
export function LobbyStage({
  game,
  embedded = false,
  onDrawn,
}: {
  game: LobbyGame;
  /** Fills a frame owned by the parent and opens on a still view. */
  embedded?: boolean;
  onDrawn?: () => void;
}) {
  const { sceneRef, state, player, yaw, pitch, jumpHeight, nearest, enteredLab, enterLab, beginLookDrag, updateLookDrag, updateLookHover, endLookDrag } = game;

  return (
    <div
      ref={sceneRef}
      tabIndex={embedded ? -1 : undefined}
      className={`relative overflow-hidden bg-[linear-gradient(180deg,#09111b_0%,#05070b_100%)] touch-none ${embedded ? "h-full outline-none" : FRAME}`}
      onClick={() => {
        if (!enteredLab) enterLab();
      }}
      onMouseMove={updateLookHover}
      onPointerDown={beginLookDrag}
      onPointerMove={updateLookDrag}
      onPointerUp={endLookDrag}
      onPointerCancel={endLookDrag}
      onLostPointerCapture={endLookDrag}
    >
      <Canvas className="absolute inset-0 h-full w-full" camera={embedded ? RESTING_CAMERA : { position: [0, 1.68, 3.45], fov: 64 }}>
        <LabRoom player={player} yaw={yaw} pitch={pitch} jumpHeight={jumpHeight} state={state} nearest={nearest} cameraMode={state.cameraMode} />
        {onDrawn && <DrawnSignal onDrawn={onDrawn} />}
      </Canvas>
      <LobbyHud game={game} />
    </div>
  );
}
