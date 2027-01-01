import { ROOM, STATIONS } from "../stations.ts";
import type { Vec2 } from "../types.ts";

export function MiniMap({
  player,
  yaw,
  enteredLab,
}: {
  player: Vec2;
  yaw: number;
  enteredLab: boolean;
}) {
  const toPct = (value: number, axis: "x" | "z") => {
    const size = axis === "x" ? ROOM.width : ROOM.depth;
    return ((value + size / 2) / size) * 100;
  };

  return (
    <div className="absolute right-4 top-4 z-20 w-[170px] rounded-[20px] border border-white/10 bg-black/48 p-3 backdrop-blur-md">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-[0.36em] text-[#7657C8]/70">Mini map</p>
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#30383B]/46">{enteredLab ? "active" : "entry"}</p>
      </div>
      <div className="relative mt-3 h-[120px] rounded-[16px] border border-[#334155]/60 bg-[linear-gradient(180deg,rgba(15,23,42,0.95)_0%,rgba(2,6,23,0.9)_100%)]">
        <div className="absolute inset-[10px] rounded-[12px] border border-[#334155]/50" />
        <div className="absolute left-[10px] top-1/2 h-px w-[calc(100%-20px)] bg-[#334155]/50" />
        <div className="absolute top-[10px] left-1/2 h-[calc(100%-20px)] w-px bg-[#334155]/50" />
        {STATIONS.map((station) => (
          <div
            key={station.id}
            className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#7657C8]/70 shadow-[0_0_10px_rgba(118,87,200,0.35)]"
            style={{
              left: `${toPct(station.position.x, "x")}%`,
              top: `${toPct(station.position.z, "z")}%`,
            }}
          />
        ))}
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${toPct(player.x, "x")}%`,
            top: `${toPct(player.z, "z")}%`,
          }}
        >
          <div
            className="h-3 w-3 rounded-full bg-[#38C6A3] shadow-[0_0_14px_rgba(56,198,163,0.9)]"
            style={{ transform: `rotate(${yaw}rad)` }}
          />
          <div className="mx-auto mt-1 h-0 w-0 border-l-[5px] border-r-[5px] border-t-[8px] border-l-transparent border-r-transparent border-t-[#38C6A3]/90" />
        </div>
      </div>
      <p className="mt-2 text-[10px] leading-4 text-[#30383B]/62">Move with WASD. Space jumps. E interacts when labels appear.</p>
    </div>
  );
}
