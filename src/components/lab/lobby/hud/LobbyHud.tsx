import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ScanSearch, Shield, ToggleLeft, Waves } from "lucide-react";
import { getMissionStep } from "../mission.ts";
import type { LobbyGame } from "../useLobbyGame.ts";
import { ToolButton } from "./controls.tsx";
import { MiniMap } from "./MiniMap.tsx";
import { OverviewOverlay } from "./OverviewOverlay.tsx";

/** Everything drawn over the canvas: mission card, prompts, action bar, pause and intro overlays. */
export function LobbyHud({ game }: { game: LobbyGame }) {
  const { state, player, yaw, nearest, introVisible, enteredLab, fullscreenLocked, interact, runBellState, runShots, setFocus, requestFullscreenMode, stepForward } = game;
  const bellReady = state.systemTested && state.opticalAligned && state.qpuDoorOpen;
  const missionStep = getMissionStep(state, enteredLab);

  return (
    <>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(255,255,255,0.08),transparent_35%),linear-gradient(180deg,rgba(0,0,0,0.02)_0%,rgba(0,0,0,0.34)_100%)]" />
      <MiniMap player={player} yaw={yaw} enteredLab={enteredLab} />

      <div className="pointer-events-none absolute left-4 top-4 z-20 w-[320px] max-w-[calc(100%-5rem)] rounded-[24px] border border-white/10 bg-[#ECEDEA]/88 p-4 text-[#222829] shadow-[0_18px_50px_rgba(0,0,0,0.2)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-[#7657C8]/80">{missionStep.label}</p>
            <p className="mt-1 text-base font-semibold tracking-[-0.03em] text-[#222829]">{missionStep.title}</p>
          </div>
          <div className="rounded-full border border-[#B9BEC0]/50 bg-white/70 px-3 py-1 text-[11px] uppercase tracking-[0.24em] text-[#30383B]">
            {missionStep.progressLabel}
          </div>
        </div>
        <p className="mt-2 text-sm leading-6 text-[#30383B]/80">{missionStep.detail}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full border border-[#B9BEC0]/50 bg-white/80">
          <div className="h-full bg-gradient-to-r from-[#3A8DDE] via-[#38C6A3] to-[#7657C8]" style={{ width: `${missionStep.progressValue}%` }} />
        </div>
      </div>

      <div className="pointer-events-none absolute left-4 top-28 z-20">
        <AnimatePresence>
          {(!enteredLab || (nearest.station && nearest.proximity !== "far" && !state.focus)) && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="rounded-full border border-white/12 bg-black/45 px-4 py-2 text-[11px] uppercase tracking-[0.3em] text-white/60 backdrop-blur-sm"
            >
              {!enteredLab ? "[E] enter lab" : nearest.ready ? "[E] inspect" : nearest.station?.name}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {(nearest.station?.id === "readout" || state.focus === "readout") && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            className="pointer-events-auto absolute right-4 top-[calc(7rem+1rem)] z-20 w-[310px] rounded-[24px] border border-white/12 bg-black/52 p-4 text-white shadow-[0_18px_50px_rgba(0,0,0,0.28)] backdrop-blur-md"
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-[#CBB7FF]">
              Final step
            </p>
            <p className="mt-2 text-[16px] font-semibold tracking-[-0.03em]">
              Bell experiment queue
            </p>
            <p className="mt-2 text-sm leading-6 text-white/68">
              {bellReady
                ? "You are at the readout station. Start the Bell state and then run the shot queue."
                : "Go back and finish console, optics, and QPU first. The Bell queue unlocks after that."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ToolButton
                icon={Waves}
                label={bellReady ? (state.experimentSelected === "bell" ? "Bell running" : "Bell state") : "Bell state locked"}
                onClick={runBellState}
                active={state.experimentSelected === "bell"}
              />
              <ToolButton
                icon={ToggleLeft}
                label="Run shots"
                onClick={runShots}
                active={state.experimentSelected === "bell" && state.experimentRunning}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className={`h-3 w-3 rounded-full border ${nearest.ready ? "border-cyan-200 bg-cyan-200/30" : "border-white/40 bg-white/10"}`} />
      </div>

      <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <ToolButton
            icon={Shield}
            label="Forward"
            onClick={stepForward}
          />
          <ToolButton icon={ArrowRight} label="Inspect [E]" onClick={interact} active={nearest.ready} />
          <ToolButton icon={ToggleLeft} label="Leave [R]" onClick={() => setFocus(null)} />
          {fullscreenLocked && enteredLab && (
            <ToolButton icon={ScanSearch} label="Re-enter fullscreen" onClick={requestFullscreenMode} active />
          )}
        </div>
        <div className="rounded-full border border-white/10 bg-black/45 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.28em] text-white/50">
          {state.paused ? "PAUSED" : state.focus ? `FOCUS / ${state.focus.toUpperCase()}` : !enteredLab ? "ENTER LAB" : nearest.ready ? "READY" : "MOVE TO STATIONS"}
        </div>
      </div>

      <OverviewOverlay open={state.overviewOpen} state={state} />

      <AnimatePresence>
        {state.paused && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm"
          >
            <div className="max-w-md rounded-[28px] border border-white/10 bg-[#070b12]/90 p-6 text-center shadow-[0_28px_100px_rgba(0,0,0,0.55)]">
              <p className="font-mono text-[11px] uppercase tracking-[0.42em] text-cyan-200/70">Paused</p>
              <h3 className="mt-3 text-[clamp(1.8rem,3vw,2.8rem)] font-medium tracking-[-0.05em] text-white">The lab is still here.</h3>
              <p className="mt-4 text-sm leading-7 text-white/66">Press Esc again to resume and keep walking around the machine.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {introVisible && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/72 p-6 backdrop-blur-sm"
          >
            <div className="max-w-2xl rounded-[28px] border border-white/10 bg-[#070b12]/90 p-6 text-center shadow-[0_28px_100px_rgba(0,0,0,0.55)]">
              <p className="font-mono text-[11px] uppercase tracking-[0.42em] text-cyan-200/70">System boot</p>
              <h3 className="mt-3 text-[clamp(1.8rem,3vw,3rem)] font-medium tracking-[-0.05em] text-white">Walk into the lab.</h3>
              <p className="mt-4 text-sm leading-7 text-white/66">
                A compact lab foundation with a real 3D machine, grounded movement, and an openable QPU service panel.
              </p>
              <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.32em] text-white/42">
                WASD move · Mouse look · Space jump · E interact · R exit · Tab overview · Esc pause
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
