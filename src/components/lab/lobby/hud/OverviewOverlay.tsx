import { AnimatePresence, motion } from "framer-motion";
import type { WorldState } from "../types.ts";

export function OverviewOverlay({
  open,
  state,
}: {
  open: boolean;
  state: WorldState;
}) {
  const items = [
    ["CONTROL CONSOLE", state.systemTested ? "ONLINE" : "STANDBY"],
    ["OPTICAL / LASER", state.opticalAligned ? "ALIGNED" : "DEGRADED"],
    ["VACUUM / QPU", state.qpuDoorOpen ? "OPEN" : "SEALED"],
    ["READOUT", state.readoutArmed ? "READY" : "STANDBY"],
    [
      "EXPERIMENT",
      state.experimentRunning
        ? `${(state.experimentSelected ?? "CALIBRATION").toUpperCase()} RUNNING`
        : state.experimentSelected
          ? state.experimentSelected.toUpperCase()
          : "IDLE",
    ],
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          className="pointer-events-none absolute left-4 top-4 z-20 max-w-md rounded-[24px] border border-white/10 bg-black/55 p-4 backdrop-blur-md"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.34em] text-cyan-200/70">Conceptual system overview</p>
          <div className="mt-3 space-y-2">
            {items.map(([label, value]) => (
              <div key={label} className="flex items-center justify-between rounded-2xl border border-white/8 bg-white/5 px-3 py-2">
                <span className="text-sm text-white/82">{label}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/42">{value}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm leading-6 text-white/64">This is the whole machine, not a slideshow.</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
