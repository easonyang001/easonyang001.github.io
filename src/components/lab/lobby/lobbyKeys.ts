export interface LobbyKeyContext {
  /** Pointer lock or fullscreen is held by the stage. */
  engaged: boolean;
  /** Keyboard focus is on the stage or one of its buttons. */
  focusInside: boolean;
  /** The focused element is a control that needs Space for itself. */
  onControl: boolean;
  /** Ctrl, Alt or Meta is held: a browser shortcut, not a game key. */
  modified: boolean;
}

/**
 * Whether a key belongs to the lab when it is one part of a longer page.
 * Tab always leaves the stage unless the visitor is fully inside, where Esc leads out.
 */
export function lobbyOwnsKey(key: string, context: LobbyKeyContext): boolean {
  if (context.modified) return false;
  if (context.engaged) return true;
  if (!context.focusInside) return false;
  if (["Tab", "Enter", "ArrowUp", "ArrowDown"].includes(key)) return false;
  return !(key === " " && context.onControl);
}
