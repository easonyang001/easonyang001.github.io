import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LOBBY_MIN_WIDTH,
  LOBBY_VIEW_KEY,
  lobbyCapability,
  resolveLobbyView,
  type LobbyView,
} from "../../../lib/lab/lobbyCapability.ts";
import { LabSegmented } from "../controls/LabSegmented.tsx";
import { usePrefersReducedMotion } from "../stage/usePrefersReducedMotion.ts";
import WebGLGate from "../stage/WebGLGate.tsx";
import { detectWebGL } from "../stage/webglSupport.ts";
import type { LobbySceneProps } from "./LobbyScene.tsx";

// Shows the poster and, where the device and the visitor allow it, swaps in the
// 3D lab after the page has loaded. Must not import three.js: the scene is
// reached only through the dynamic import below.

/** Total time the scene gets, from its first request to its first drawn frame. */
const LOAD_TIMEOUT_MS = 10_000;

const VIEW_OPTIONS = [
  { value: "3d", label: "3D lab" },
  { value: "path", label: "Path list" },
] as const;

const frame = "relative isolate overflow-hidden rounded-lg border border-border bg-surface";
const stageFrame = `${frame} aspect-video min-h-[560px] w-full`;
const bannerFrame = `${frame} aspect-video w-full md:aspect-auto md:h-80`;

function readStoredView(): string | null {
  try {
    return window.localStorage.getItem(LOBBY_VIEW_KEY);
  } catch {
    return null;
  }
}

function storeView(view: LobbyView) {
  try {
    window.localStorage.setItem(LOBBY_VIEW_KEY, view);
  } catch {
    // Storage blocked: the choice still holds until the page is left.
  }
}

const readSaveData = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

/** Runs once the page has loaded and the browser is idle. Returns the cancel function. */
function whenIdleAfterLoad(task: () => void): () => void {
  let idle: number | undefined;
  let timer: number | undefined;
  const schedule = () => {
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback === "function") {
      idle = window.requestIdleCallback(task, { timeout: 2000 });
    } else {
      timer = window.setTimeout(task, 200);
    }
  };
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
  return () => {
    window.removeEventListener("load", schedule);
    if (idle !== undefined) window.cancelIdleCallback(idle);
    window.clearTimeout(timer);
  };
}

function LobbyPoster() {
  return (
    <img
      src="/lab/lobby-poster.webp"
      width={1600}
      height={900}
      decoding="sync"
      alt="The trapped-ion lab in 3D: a control desk and electronics rack on the left, the optical table at the back, the processor enclosure on the right."
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

export default function LobbyGate({ listId }: { listId: string }) {
  // Not useSearchParams: nothing else uses it and it would grow the main chunk.
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [storedView, setStoredView] = useState(readStoredView);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [status, setStatus] = useState<"waiting" | "loading" | "ready" | "failed">("waiting");
  const [Scene, setScene] = useState<ComponentType<LobbySceneProps> | null>(null);
  const timeoutRef = useRef<number>();

  const reducedMotion = usePrefersReducedMotion();
  const finePointer = useMediaQuery("(pointer: fine)");
  const wide = useMediaQuery(`(min-width: ${LOBBY_MIN_WIDTH}px)`);
  const saveData = useMemo(readSaveData, []);
  const view = resolveLobbyView(new URLSearchParams(search).get("view"), storedView);

  const { load3d, offer3d, reason } = lobbyCapability({
    webgl,
    reducedMotion,
    saveData,
    finePointer,
    viewportWidth: wide ? LOBBY_MIN_WIDTH : 0,
    view,
  });

  useEffect(() => {
    if (reason !== "checking") return;
    return whenIdleAfterLoad(() => setWebgl(detectWebGL()));
  }, [reason]);

  useEffect(() => {
    if (!load3d) return;
    let current = true;
    const giveUp = () => {
      if (!current) return;
      current = false;
      window.clearTimeout(timeoutRef.current);
      setScene(null);
      setStatus("failed");
    };
    setStatus("loading");
    timeoutRef.current = window.setTimeout(giveUp, LOAD_TIMEOUT_MS);
    import("./LobbyScene.tsx").then((module) => {
      if (current) setScene(() => module.default);
    }, giveUp);
    return () => {
      current = false;
      window.clearTimeout(timeoutRef.current);
      setScene(null);
      setStatus("waiting");
    };
  }, [load3d]);

  const onReady = useCallback(() => {
    window.clearTimeout(timeoutRef.current);
    setStatus("ready");
  }, []);

  const chooseView = (next: LobbyView) => {
    storeView(next);
    setStoredView(next);
    const params = new URLSearchParams(search);
    if (params.has("view")) {
      params.delete("view");
      navigate({ pathname, search: params.toString() }, { replace: true });
    }
  };

  // A browser found to lack WebGL keeps the tall frame, so nothing jumps.
  const tall = view === "3d" && (offer3d || reason === "no-webgl");
  const still = (
    <>
      <div className={tall ? stageFrame : bannerFrame}>
        <LobbyPoster />
      </div>
      {tall && (
        <p className="mt-4 min-h-11 text-small text-text-secondary">
          {status === "loading" && "Loading the 3D lab"}
        </p>
      )}
    </>
  );

  return (
    <div className="relative" data-lobby={load3d ? status : reason}>
      <a
        href={`#${listId}`}
        className="sr-only focus:not-sr-only focus:absolute focus:bottom-full focus:left-0 focus:z-10 focus:mb-2 focus:rounded-md focus:border focus:border-accent focus:bg-surface focus:px-4 focus:py-3 focus:text-small focus:font-medium focus:text-text-primary"
      >
        Skip to the learning path
      </a>

      {offer3d && (
        <div className="mb-6 w-fit">
          <LabSegmented label="View" options={VIEW_OPTIONS} value={view} onChange={chooseView} />
        </div>
      )}

      {Scene && load3d ? (
        <WebGLGate className="" fallback={still}>
          <Scene
            frameClassName={stageFrame}
            poster={<LobbyPoster />}
            ready={status === "ready"}
            onReady={onReady}
          />
        </WebGLGate>
      ) : (
        still
      )}
    </div>
  );
}
