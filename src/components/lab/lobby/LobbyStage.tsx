import { Canvas } from "@react-three/fiber";
import { LobbyHud } from "./hud/LobbyHud.tsx";
import { LabRoom } from "./scene/LabRoom.tsx";
import type { LobbyGame } from "./useLobbyGame.ts";

/** The framed 3D viewport: canvas, look/drag input surface and HUD. */
export function LobbyStage({ game }: { game: LobbyGame }) {
  const { sceneRef, state, player, yaw, pitch, jumpHeight, nearest, enteredLab, enterLab, beginLookDrag, updateLookDrag, updateLookHover, endLookDrag } = game;

  return (
    <div
      ref={sceneRef}
      className="relative mt-6 h-[78vh] min-h-[760px] overflow-hidden rounded-[28px] border border-white/10 bg-[linear-gradient(180deg,#09111b_0%,#05070b_100%)] touch-none"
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
      <Canvas className="absolute inset-0 h-full w-full" camera={{ position: [0, 1.68, 3.45], fov: 64 }}>
        <LabRoom player={player} yaw={yaw} pitch={pitch} jumpHeight={jumpHeight} state={state} nearest={nearest} cameraMode={state.cameraMode} />
      </Canvas>
      <LobbyHud game={game} />
    </div>
  );
}
