import type { ReactNode } from "react";

/** Static placeholder rows. The page announces 載入中 itself, in its live region. */
export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="divide-y divide-border border-y border-border">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-3 py-4">
          <div className="h-4 w-2/3 rounded-md bg-surface-raised md:w-1/3" />
          <div className="h-3 w-1/2 rounded-md bg-surface md:w-1/4" />
        </div>
      ))}
    </div>
  );
}

/** Why a list has nothing to show, and optionally the button that gets out of it. */
export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 border-y border-border py-8">
      <p className="text-body text-text-secondary">{message}</p>
      {action}
    </div>
  );
}
