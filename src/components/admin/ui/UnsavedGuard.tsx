import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { UNSAFE_NavigationContext as NavigationContext } from "react-router-dom";
import { UnsavedGuardContext, type UnsavedGuard as Guard } from "../../../lib/admin/useUnsavedGuard.ts";
import { historyGuard } from "../../../lib/historyGuard.ts";
import ConfirmDialog from "./ConfirmDialog.tsx";

/** Where the router keeps the position of the current history entry. */
const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx;

/**
 * Asks before unsaved changes are lost to an in-app navigation. Pages report
 * them with useUnsavedGuard.
 *
 * react-router's useBlocker only works in a data router, which would make the
 * main chunk larger for every public page. This wraps the navigator that links
 * and useNavigate() read, and uses historyGuard for Back and Forward.
 */
export default function UnsavedGuard({ children }: { children: ReactNode }) {
  const navigation = useContext(NavigationContext);
  const dirty = useRef(false);
  /** The history entry being edited. */
  const editedIndex = useRef<number>();
  const [pending, setPending] = useState<{ leave: () => void } | null>(null);

  const guard = useMemo<Guard>(
    () => ({
      setDirty(next) {
        dirty.current = next;
        if (next) editedIndex.current = historyIndex();
      },
      leave(action) {
        if (dirty.current) setPending({ leave: action });
        else action();
      },
    }),
    [],
  );

  const guarded = useMemo(() => {
    const { navigator } = navigation;
    return {
      ...navigation,
      navigator: {
        createHref: navigator.createHref,
        encodeLocation: navigator.encodeLocation,
        go: navigator.go,
        push: (...args: Parameters<typeof navigator.push>) => guard.leave(() => navigator.push(...args)),
        replace: (...args: Parameters<typeof navigator.replace>) => guard.leave(() => navigator.replace(...args)),
      },
    };
  }, [navigation, guard]);

  useEffect(() => {
    historyGuard.current = (event) => {
      const from = editedIndex.current;
      const to = historyIndex();
      if (!dirty.current || from === undefined || to === undefined) return;
      event.stopImmediatePropagation();
      // The browser has already moved. Go back to the edited entry, which ends up here again.
      if (to === from) return;
      window.history.go(from - to);
      setPending({ leave: () => window.history.go(to - from) });
    };
    return () => {
      historyGuard.current = null;
    };
  }, []);

  return (
    <UnsavedGuardContext.Provider value={guard}>
      <NavigationContext.Provider value={guarded}>{children}</NavigationContext.Provider>
      {pending && (
        <ConfirmDialog
          title="離開而不儲存？"
          description="這一頁有未儲存的變更，離開後會遺失。"
          confirmLabel="離開，不儲存"
          cancelLabel="繼續編輯"
          destructive
          onConfirm={() => {
            setPending(null);
            dirty.current = false;
            pending.leave();
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </UnsavedGuardContext.Provider>
  );
}
