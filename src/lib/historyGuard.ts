/**
 * Lets the admin stop a Back or Forward before react-router reacts to it.
 *
 * Browsers call the listeners on window in the order they were added, even
 * capturing ones, so this must be imported by App.tsx, before the router mounts.
 */
export const historyGuard: { current: ((event: PopStateEvent) => void) | null } = { current: null };

if (typeof window !== "undefined") {
  window.addEventListener("popstate", (event) => historyGuard.current?.(event));
}
