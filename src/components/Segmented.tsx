import type { ReactNode } from "react";

export function Segmented({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap overflow-hidden rounded-panel border border-border">{children}</div>;
}

export function SegmentedButton({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={Boolean(active)}
      onClick={onClick}
      className={`-mb-px -mr-px flex-1 whitespace-nowrap border-b border-r border-border px-2 py-2 max-md:min-h-11 text-small font-medium transition-colors duration-150 ${
        active ? "bg-accent-subtle text-accent-hover" : "text-text-secondary hover:text-text-primary"
      }`}
    >
      {children}
    </button>
  );
}
