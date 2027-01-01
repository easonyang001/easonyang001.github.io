// Decides whether /lab may load the 3D lobby. Pure, so every condition can be
// tested without a browser. See docs/plans/2026-12-31-lab-redesign.md §3.2.

export type LobbyView = "3d" | "path";

/** localStorage key for the visitor's choice of view. */
export const LOBBY_VIEW_KEY = "mrama.lab.lobby.view";
/** The scene is steered with a mouse and keyboard and needs this much room. */
export const LOBBY_MIN_WIDTH = 768;

export interface LobbyCapabilityInput {
  /** null until the browser has been probed. */
  webgl: boolean | null;
  reducedMotion: boolean;
  saveData: boolean;
  finePointer: boolean;
  viewportWidth: number;
  view: LobbyView;
}

export type LobbyCapabilityReason =
  | "ready"
  | "checking"
  | "path-chosen"
  | "reduced-motion"
  | "save-data"
  | "coarse-pointer"
  | "narrow-viewport"
  | "no-webgl";

export interface LobbyCapability {
  /** The scene, and with it three.js, may be requested. */
  load3d: boolean;
  /** The device could run it, so offering the choice of view makes sense. */
  offer3d: boolean;
  reason: LobbyCapabilityReason;
}

/** Device limits come before the visitor's choice, which comes before the probe. */
function firstReason(input: LobbyCapabilityInput): LobbyCapabilityReason {
  if (input.reducedMotion) return "reduced-motion";
  if (input.saveData) return "save-data";
  if (!input.finePointer) return "coarse-pointer";
  if (input.viewportWidth < LOBBY_MIN_WIDTH) return "narrow-viewport";
  if (input.webgl === false) return "no-webgl";
  if (input.view === "path") return "path-chosen";
  return input.webgl === null ? "checking" : "ready";
}

export function lobbyCapability(input: LobbyCapabilityInput): LobbyCapability {
  const reason = firstReason(input);
  return {
    load3d: reason === "ready",
    offer3d: reason === "ready" || reason === "checking" || reason === "path-chosen",
    reason,
  };
}

/** `?view=path` wins over the stored choice; anything unknown means 3D. */
export function resolveLobbyView(queryView: string | null, storedView: string | null): LobbyView {
  return queryView === "path" || storedView === "path" ? "path" : "3d";
}
