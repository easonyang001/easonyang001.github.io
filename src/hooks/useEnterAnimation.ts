import { useLayoutEffect, useRef } from "react";

/**
 * Plays a one-off entrance with the Web Animations API when the element mounts.
 * For the site shell (Navbar), which every route loads: importing framer-motion
 * there would put the whole library in the main chunk.
 *
 * `getKeyframes` runs before the first paint, so it can measure the element.
 * Skipped under prefers-reduced-motion.
 */
export function useEnterAnimation<T extends HTMLElement>(
  getKeyframes: (element: T) => Keyframe[],
  options: KeyframeAnimationOptions
) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element?.animate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = element.animate(getKeyframes(element), options);
    return () => animation.cancel();
    // Entrance only: later changes to the arguments must not replay it.
  }, []);

  return ref;
}
