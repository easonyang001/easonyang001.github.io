export type WebGLGateReason =
  | "ready"
  | "checking"
  | "reduced-motion"
  | "no-webgl"
  | "context-lost"
  | "scene-error";

export interface WebGLGateInput {
  /** null until the browser has been probed. */
  webgl: boolean | null;
  reducedMotion: boolean;
  /** For scenes that stay still under reduced motion by themselves. */
  allowReducedMotion?: boolean;
  contextLost?: boolean;
  sceneFailed?: boolean;
}

export interface WebGLGateDecision {
  show: "scene" | "fallback";
  reason: WebGLGateReason;
}

/** The scene shows only when nothing speaks against it; otherwise the fallback does. */
export function decideWebGLGate(input: WebGLGateInput): WebGLGateDecision {
  const fallback = (reason: WebGLGateReason): WebGLGateDecision => ({ show: "fallback", reason });
  if (input.reducedMotion && !input.allowReducedMotion) return fallback("reduced-motion");
  if (input.webgl === null) return fallback("checking");
  if (!input.webgl) return fallback("no-webgl");
  if (input.sceneFailed) return fallback("scene-error");
  if (input.contextLost) return fallback("context-lost");
  return { show: "scene", reason: "ready" };
}

/** Probes WebGL 2, which three.js requires (WebGL 1 support was removed in r163). */
export function detectWebGL(
  createCanvas: () => HTMLCanvasElement = () => document.createElement("canvas"),
): boolean {
  try {
    const context = createCanvas().getContext("webgl2");
    if (!context) return false;
    // Browsers cap live contexts; hand the probe's back right away.
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
