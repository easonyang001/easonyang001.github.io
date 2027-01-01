import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LOBBY_MIN_WIDTH,
  LOBBY_VIEW_KEY,
  lobbyCapability,
  resolveLobbyView,
  type LobbyView,
} from "../../../lib/lab/lobbyCapability.ts";
import { usePrefersReducedMotion } from "../stage/usePrefersReducedMotion.ts";
import WebGLGate from "../stage/WebGLGate.tsx";
import { detectWebGL } from "../stage/webglSupport.ts";
import type { LobbySceneProps } from "./LobbyScene.tsx";

// The opening view of /lab: title over the poster and, where the device and the
// visitor allow it, the 3D scene once the page has loaded. Must not import three.js: the scene is
// reached only through the dynamic import below.

/** Total time the scene gets, from its first request to its first drawn frame. */
const LOAD_TIMEOUT_MS = 10_000;

// The poster is a 16:9 frame of the scene at rest. The scene scales with the
// height of its frame, so covering it lines the two up; below 3:2 the scene
// shrinks towards the floor instead, and the poster follows.
const posterTall =
  "absolute inset-0 h-full w-full object-cover [@media(max-aspect-ratio:3/2)]:inset-auto [@media(max-aspect-ratio:3/2)]:left-1/2 [@media(max-aspect-ratio:3/2)]:top-[62%] [@media(max-aspect-ratio:3/2)]:h-auto [@media(max-aspect-ratio:3/2)]:w-[118%] [@media(max-aspect-ratio:3/2)]:max-w-none [@media(max-aspect-ratio:3/2)]:-translate-x-1/2 [@media(max-aspect-ratio:3/2)]:-translate-y-[62%] [@media(max-aspect-ratio:3/2)]:[mask-image:linear-gradient(#000_75%,transparent)]";
const posterCompact =
  "mt-4 aspect-video w-full object-cover [mask-image:linear-gradient(#000_70%,transparent)] md:absolute md:inset-x-0 md:top-0 md:mt-0 md:aspect-auto md:h-[560px] md:object-top";

const quietButton =
  "pointer-events-auto min-h-11 rounded-md px-2 transition-colors duration-150 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";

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

export default function LobbyGate({ listId }: { listId: string }) {
  // Not useSearchParams: nothing else uses it and it would grow the main chunk.
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [storedView, setStoredView] = useState(readStoredView);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [status, setStatus] = useState<"waiting" | "loading" | "ready" | "failed">("waiting");
  const [Scene, setScene] = useState<ComponentType<LobbySceneProps> | null>(null);
  const [paused, setPaused] = useState(false);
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

  // Only a scene that was running: a cancelled load has reset the status already.
  const onGone = useCallback(() => setStatus((current) => (current === "ready" ? "failed" : current)), []);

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
  const ready = load3d && status === "ready";

  return (
    <section
      data-lobby={load3d ? status : reason}
      className={`relative overflow-hidden ${tall ? "h-[100svh] min-h-[640px]" : "md:h-[608px]"}`}
    >
      <div className="pointer-events-none relative z-10 mx-auto max-w-content px-6 pt-36 md:px-12 md:pt-44">
        <h1 className="text-h2 text-text-primary md:text-h2-lg">Quantum Lab</h1>
        <p className="mt-4 max-w-[320px] text-body-lg text-text-secondary">
          Five stations, from the state of one qubit to a research problem.
        </p>
        <a
          href={`#${listId}`}
          className="sr-only focus:not-sr-only focus:pointer-events-auto focus:absolute focus:mt-4 focus:rounded-md focus:border focus:border-accent focus:bg-surface focus:px-4 focus:py-3 focus:text-small focus:font-medium focus:text-text-primary"
        >
          Skip to the learning path
        </a>
      </div>

      <img
        src="/lab/lobby-poster.webp"
        width={1600}
        height={900}
        decoding="sync"
        alt="A lattice of linked qubits above an energy landscape with violet valleys, and two Bloch spheres magnifying single qubits."
        className={`transition-opacity duration-500 ${tall ? posterTall : posterCompact} ${ready ? "opacity-0" : "opacity-100"}`}
      />

      {/* While the gate shows nothing, the poster underneath is the fallback. */}
      {Scene && load3d && (
        <WebGLGate className="absolute inset-0" fallback={null}>
          <Scene paused={paused} onReady={onReady} onGone={onGone} />
        </WebGLGate>
      )}

      <div className="pointer-events-none inset-x-0 bottom-0 z-10 mx-auto flex max-w-content items-center justify-between gap-6 px-6 pb-6 pt-2 text-small text-text-secondary md:absolute md:px-12">
        <p>Concept illustration: a coupling graph settling over an energy landscape.</p>
        {offer3d && (
          <div className="flex shrink-0 items-center gap-4">
            {load3d && status === "loading" && <p>Loading 3D</p>}
            {ready && (
              <button type="button" onClick={() => setPaused((value) => !value)} className={quietButton}>
                {paused ? "Resume motion" : "Pause motion"}
              </button>
            )}
            <button
              key="view"
              type="button"
              onClick={() => chooseView(view === "3d" ? "path" : "3d")}
              className={`${quietButton} -mr-2`}
            >
              {view === "3d" ? "Turn off 3D" : "Show in 3D"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
