import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion.ts";
import { decideWebGLGate, detectWebGL } from "./webglSupport.ts";

export interface WebGLGateProps {
  /**
   * The 3D scene. Pass a `lazy()` component: its chunk is requested only once
   * the gate opens. This module itself must never import three.js.
   */
  children: ReactNode;
  /** Complete non-WebGL version. Also shown while probing and loading. */
  fallback: ReactNode;
  /** Keep the scene under reduced motion; it must then hold still by itself. */
  allowReducedMotion?: boolean;
  className?: string;
}

/** A lost context may come back by itself; wait this long before giving up. */
const CONTEXT_RESTORE_MS = 1500;

class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("3D scene failed, showing its fallback:", error, info.componentStack);
    this.props.onError();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Renders a 3D scene only where it can run; everyone else gets the fallback. */
export default function WebGLGate({
  children,
  fallback,
  allowReducedMotion = false,
  className = "h-full w-full",
}: WebGLGateProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);
  const onSceneError = useCallback(() => setSceneFailed(true), []);
  const blockedByMotion = reducedMotion && !allowReducedMotion;

  useEffect(() => {
    if (!blockedByMotion && webgl === null) setWebgl(detectWebGL());
  }, [blockedByMotion, webgl]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let timer: number | undefined;
    const onLost = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setContextLost(true), CONTEXT_RESTORE_MS);
    };
    const onRestored = () => window.clearTimeout(timer);
    // Context events do not bubble, but ancestors still see them while capturing.
    root.addEventListener("webglcontextlost", onLost, true);
    root.addEventListener("webglcontextrestored", onRestored, true);
    return () => {
      window.clearTimeout(timer);
      root.removeEventListener("webglcontextlost", onLost, true);
      root.removeEventListener("webglcontextrestored", onRestored, true);
    };
  }, []);

  const { show, reason } = decideWebGLGate({
    webgl,
    reducedMotion,
    allowReducedMotion,
    contextLost,
    sceneFailed,
  });

  return (
    <div ref={rootRef} className={className} data-webgl-gate={reason}>
      {show === "scene" ? (
        <SceneBoundary fallback={fallback} onError={onSceneError}>
          <Suspense fallback={fallback}>{children}</Suspense>
        </SceneBoundary>
      ) : (
        fallback
      )}
    </div>
  );
}
