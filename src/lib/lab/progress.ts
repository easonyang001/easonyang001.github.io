// Lab progress in localStorage. Key and JSON shape are the ones LabNarrative
// already writes, so progress saved before this module existed still counts.

export const LAB_PROGRESS_EVENT = "mrama:lab-learning";

export interface LabProgress {
  stepIndex: number;
  completed: boolean;
}

export function labProgressKey(slug: string): string {
  return `mrama.lab.${slug}.progress`;
}

/** Null when nothing usable is stored. Never throws, so the Lab stays available. */
export function readLabProgress(slug: string): LabProgress | null {
  if (typeof window === "undefined") return null;
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(labProgressKey(slug)) ?? "null");
    if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return null;
    const { stepIndex, completed } = stored as Partial<Record<keyof LabProgress, unknown>>;
    return {
      stepIndex: typeof stepIndex === "number" && Number.isFinite(stepIndex) ? Math.max(0, Math.floor(stepIndex)) : 0,
      completed: completed === true,
    };
  } catch {
    // Malformed JSON, or storage blocked by the browser.
    return null;
  }
}

/** Saves and notifies listeners. Returns false when the browser refused to store it. */
export function writeLabProgress(slug: string, progress: LabProgress): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(labProgressKey(slug), JSON.stringify(progress));
  } catch {
    return false;
  }
  window.dispatchEvent(
    new CustomEvent(LAB_PROGRESS_EVENT, { detail: { lab: slug, complete: progress.completed } })
  );
  return true;
}

/** Saves the mission position. A tool once completed stays completed, e.g. after a restart. */
export function saveLabStep(slug: string, stepIndex: number, completed: boolean): boolean {
  return writeLabProgress(slug, { stepIndex, completed: completed || readLabProgress(slug)?.completed === true });
}

/** Marks a tool finished and keeps any step position already stored. */
export function completeLab(slug: string): boolean {
  return writeLabProgress(slug, { stepIndex: readLabProgress(slug)?.stepIndex ?? 0, completed: true });
}

export function readCompletedLabs(slugs: readonly string[]): Set<string> {
  return new Set(slugs.filter((slug) => readLabProgress(slug)?.completed));
}

/** First unfinished tool in path order; null when all are done. */
export function nextIncompleteLab(slugs: readonly string[], completed: ReadonlySet<string>): string | null {
  return slugs.find((slug) => !completed.has(slug)) ?? null;
}

/** Fires on progress in this tab and in other tabs. Returns the unsubscribe function. */
export function subscribeLabProgress(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", listener);
  window.addEventListener(LAB_PROGRESS_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(LAB_PROGRESS_EVENT, listener);
  };
}
