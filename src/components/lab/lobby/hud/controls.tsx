import type { ComponentType } from "react";

export function MiniStat({
  label,
  value,
  active,
}: {
  label: string;
  value: string;
  active?: boolean;
}) {
  return (
    <div className={`rounded-2xl border px-3 py-3 ${active ? "border-cyan-300/20 bg-cyan-300/10" : "border-white/10 bg-white/5"}`}>
      <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/42">{label}</p>
      <p className="mt-1 text-sm font-medium text-white">{value}</p>
    </div>
  );
}

export function ToolButton({
  icon: Icon,
  label,
  onClick,
  active,
}: {
  icon: ComponentType<any>;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
        active
          ? "border-cyan-300/22 bg-cyan-300/12 text-cyan-50"
          : "border-white/10 bg-white/5 text-white/84 hover:border-white/20 hover:bg-white/10"
      }`}
    >
      <Icon size={14} />
      {label}
    </button>
  );
}
