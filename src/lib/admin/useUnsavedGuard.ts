import { createContext, useCallback, useContext, useEffect, useLayoutEffect } from "react";

export interface UnsavedGuard {
  setDirty: (dirty: boolean) => void;
  /** Runs the action, asking first while there are unsaved changes. */
  leave: (action: () => void) => void;
}

/** Provided by components/admin/ui/UnsavedGuard.tsx. */
export const UnsavedGuardContext = createContext<UnsavedGuard>({ setDirty: () => {}, leave: (action) => action() });

/**
 * While dirty, asks before the page is left, whether inside the admin or by
 * closing the tab. Returns a function that lets the next navigation through.
 */
export function useUnsavedGuard(dirty: boolean): () => void {
  const { setDirty } = useContext(UnsavedGuardContext);

  // A layout effect, so its cleanup runs before the next page can navigate.
  useLayoutEffect(() => {
    setDirty(dirty);
    return () => setDirty(false);
  }, [setDirty, dirty]);

  useEffect(() => {
    if (!dirty) return;
    const askBrowser = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // For browsers that ignore preventDefault() here.
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", askBrowser);
    return () => window.removeEventListener("beforeunload", askBrowser);
  }, [dirty]);

  return useCallback(() => setDirty(false), [setDirty]);
}
