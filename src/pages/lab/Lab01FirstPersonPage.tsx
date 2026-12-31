import { PlayCircle, ScanSearch, SquareDashedBottomCode } from "lucide-react";
import PageShell from "../../components/PageShell.tsx";
import { MiniStat, ToolButton } from "../../components/lab/lobby/hud/controls.tsx";
import { StatusPanel } from "../../components/lab/lobby/hud/StatusPanel.tsx";
import { LobbyStage } from "../../components/lab/lobby/LobbyStage.tsx";
import { ROOM, STATIONS } from "../../components/lab/lobby/stations.ts";
import { useLobbyGame } from "../../components/lab/lobby/useLobbyGame.ts";

export default function Lab01FirstPersonPage() {
  const game = useLobbyGame();
  const { state, nearest, introVisible, bootLine, enteredLab } = game;

  const hint = state.focus
    ? STATIONS.find((item) => item.id === state.focus)?.description ?? "Inspect the highlighted station."
    : nearest.station?.description ?? "Walk toward the machine to reveal a station label.";

  return (
    <PageShell
      eyebrow="3D trapped-ion lab foundation"
      title="LAB 01: First-Person Lab"
      description="A compact research lab with grounded movement, human-scale collision, a real 3D machine, and an openable QPU enclosure."
      path="/lab/lab01-first-person"
    >
      <div className="space-y-6">
        <div className="rounded-[32px] border border-white/10 bg-[radial-gradient(circle_at_20%_15%,rgba(103,232,249,0.12),transparent_30%),radial-gradient(circle_at_80%_8%,rgba(168,85,247,0.1),transparent_22%),linear-gradient(180deg,#04070b_0%,#070c14_58%,#030406_100%)] p-5 shadow-[0_30px_100px_rgba(0,0,0,0.44)] md:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.42em] text-cyan-200/70">First 90 seconds</p>
              <h2 className="mt-2 text-[clamp(2rem,4vw,4.3rem)] font-medium leading-[0.92] tracking-[-0.06em] text-white">
                {introVisible ? bootLine : enteredLab ? "PHYSICALLY WALK THE LAB" : "ENTER THE LAB"}
              </h2>
              <p className="mt-4 max-w-2xl text-[15px] leading-7 text-white/66">
                Enter the room, approach the stations, open the QPU enclosure, and inspect the processor without leaving the page.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ToolButton icon={SquareDashedBottomCode} label="Mouse look" onClick={() => {}} />
              <ToolButton icon={ScanSearch} label="Tab overview" onClick={game.toggleOverview} active={state.overviewOpen} />
              <ToolButton icon={PlayCircle} label="Interact [E]" onClick={game.interact} active={!!nearest.ready} />
            </div>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <MiniStat label="Room" value={`${ROOM.width}m x ${ROOM.depth}m lab`} active />
            <MiniStat label="Goal" value={state.focus ? "Inspect in place" : "Find the machine"} active={!!state.focus} />
            <MiniStat label="Hint" value={hint} active={nearest.ready} />
          </div>

          <LobbyStage game={game} />
        </div>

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
      </div>
    </PageShell>
  );
}
