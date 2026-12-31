import { useEffect, useState, type ReactNode } from "react";
import { StatusPanel } from "./hud/StatusPanel.tsx";
import { LobbyStage } from "./LobbyStage.tsx";
import { useLobbyGame } from "./useLobbyGame.ts";

export interface LobbySceneProps {
  /** Frame classes, shared with the poster so the swap does not move the page. */
  frameClassName: string;
  /** Covers the stage until it has drawn. */
  poster: ReactNode;
  ready: boolean;
  onReady: () => void;
}

const CONTROLS_ID = "lab-lobby-controls";
const button =
  "min-h-11 rounded-md border px-4 text-small font-medium text-text-primary transition-colors duration-150";

/**
 * The LAB01 scene as the /lab lobby. It pulls in three.js, so only LobbyGate's
 * dynamic import may reference this module.
 */
export default function LobbyScene({ frameClassName, poster, ready, onReady }: LobbySceneProps) {
  const game = useLobbyGame({ embedded: true });
  const { state, nearest, enteredLab, sceneRef } = game;
  const [controlsOpen, setControlsOpen] = useState(false);

  useEffect(() => {
    // Leaving the page while inside must not strand the browser in fullscreen.
    const scene = sceneRef.current;
    return () => {
      if (scene && document.fullscreenElement === scene) void document.exitFullscreen().catch(() => {});
    };
  }, [sceneRef]);

  return (
    <>
      <div className={frameClassName}>
        <LobbyStage game={game} embedded onDrawn={onReady} />
        {!ready && poster}
      </div>

      <div className="mt-4 flex min-h-11 flex-wrap items-center gap-3">
        {ready && (
          <>
            <button
              type="button"
              onClick={() => {
                sceneRef.current?.focus({ preventScroll: true });
                game.requestFullscreenMode();
              }}
              className={`${button} border-transparent bg-accent-strong hover:bg-accent-strong/85`}
            >
              {enteredLab ? "Return to the lab" : "Enter the lab"}
            </button>
            <button
              type="button"
              aria-expanded={controlsOpen}
              aria-controls={CONTROLS_ID}
              onClick={() => setControlsOpen((open) => !open)}
              className={`${button} border-border hover:border-border-strong hover:bg-surface-raised`}
            >
              Lab controls
            </button>
            <p className="text-small text-text-secondary">
              WASD to move, mouse to look, E to inspect, Esc to leave.
            </p>
          </>
        )}
      </div>

      <div id={CONTROLS_ID} hidden={!controlsOpen} className="mt-4">
        {controlsOpen && (
          <StatusPanel
            state={state}
            nearest={nearest}
            enteredLab={enteredLab}
            onToggleOverview={game.toggleOverview}
            onEnterLab={game.enterLab}
            onGoToConsole={() => game.goToStation("console")}
            onGoToQpu={() => game.goToStation("qpu")}
            onOpenQpu={game.openQpu}
            onCloseQpu={game.closeQpu}
            onSystemTest={game.runSystemTest}
            onRunCalibration={game.runCalibration}
            onRunBell={game.runBellState}
            onRunSystemDiagnostics={game.runSystemDiagnostics}
            onAbortAllJobs={game.abortAllJobs}
            onIsolateCh02={game.isolateCh02}
            onEnterSafeMode={game.enterSafeMode}
            onToggleWhy={game.toggleWhy}
            onNudgeCalibration={game.nudgeCalibration}
            onLockCalibration={game.lockCalibration}
            onAdjustOptical={game.adjustOptical}
            onLockOptical={game.lockOptical}
            onCycleTutorialMode={game.cycleTutorialMode}
            onCycleCameraMode={game.cycleCameraMode}
            onRunShots={game.runShots}
            onBeginBellTask={game.beginBellTask}
            onMarkBellHadamard={game.markBellHadamard}
            onMarkBellCnot={game.markBellCnot}
            onVerifyBellControl={game.verifyBellControl}
            onInspectBellQpu={game.inspectBellQpu}
            onQueueBellExperiment={game.queueBellExperiment}
            onAdvanceBellQuiz={game.advanceBellQuiz}
            onAnswerBellQuiz={game.answerBellQuiz}
            onReset={game.resetLab}
          />
        )}
      </div>
    </>
  );
}
