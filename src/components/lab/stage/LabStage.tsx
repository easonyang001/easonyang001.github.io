import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { StageClock } from "./stageClock.ts";
import { canvasPixels, clampDpr } from "./stageSize.ts";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion.ts";

export interface StageFrame {
  /** CSS pixels. */
  width: number;
  height: number;
  /** Capped at 2. */
  dpr: number;
  /** False while the stage is offscreen or the tab is hidden. */
  active: boolean;
  reducedMotion: boolean;
}

export interface LabStageProps {
  /** Short name of the figure, e.g. "Energy landscape". */
  label: string;
  /** Text alternative that follows the state, e.g. "State |+⟩, P(0) = 0.50". */
  description: string;
  /**
   * Paints the stage canvas in CSS-pixel coordinates on a cleared context.
   * Runs when this function or the frame changes, so memoize it on its data.
   * With `clock`, it also runs on every clock change without a React render;
   * read the time from `clock.getSnapshot()` inside.
   */
  draw?: (context: CanvasRenderingContext2D, frame: StageFrame) => void;
  /** SVG or HTML content; the function form receives the measured frame. */
  children?: ReactNode | ((frame: StageFrame) => ReactNode);
  /** Clock to suspend while the stage is not visible. Also repaints `draw`. */
  clock?: StageClock;
  /** Sizing classes. The height must not depend on the content. */
  className?: string;
}

/** Quiet time before a changed description is handed to screen readers. */
const DESCRIPTION_SETTLE_MS = 600;

function useStageSize(ref: RefObject<HTMLElement>) {
  const [size, setSize] = useState({ width: 0, height: 0, dpr: 1 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const next = {
        width: element.clientWidth,
        height: element.clientHeight,
        dpr: clampDpr(window.devicePixelRatio),
      };
      setSize((previous) =>
        previous.width === next.width &&
        previous.height === next.height &&
        previous.dpr === next.dpr
          ? previous
          : next,
      );
    };
    measure();
    // Zooming or moving to another screen changes the DPR and fires "resize".
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [ref]);

  return size;
}

function useStageActive(ref: RefObject<HTMLElement>) {
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(() => !document.hidden);

  useEffect(() => {
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) =>
      setInView(entries[entries.length - 1].isIntersecting),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);

  return inView && tabVisible;
}

/** Follows `text` once it stops changing, so playback does not flood live regions. */
function useSettledText(text: string) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(text), DESCRIPTION_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [text]);
  return settled;
}

/** Shared frame for Lab visualizations: sizing, DPR cap, visibility, text alternative. */
export default function LabStage({
  label,
  description,
  draw,
  children,
  clock,
  className = "h-[320px] md:h-[440px]",
}: LabStageProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { width, height, dpr } = useStageSize(areaRef);
  const active = useStageActive(areaRef);
  const reducedMotion = usePrefersReducedMotion();
  const settledDescription = useSettledText(description);
  const measured = width > 0 && height > 0;
  const missingDescription = description.trim() === "";

  useEffect(() => {
    if (import.meta.env.DEV && missingDescription) {
      console.warn(`LabStage "${label}" has no text alternative; pass a description.`);
    }
  }, [label, missingDescription]);

  useEffect(() => {
    if (!clock) return;
    clock.setSuspended(!active);
    return () => clock.setSuspended(false);
  }, [clock, active]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !draw || !measured || !active) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const pixels = canvasPixels(width, height, dpr);
    // Assigning a canvas size clears it and reallocates; only do so on change.
    if (canvas.width !== pixels.width) canvas.width = pixels.width;
    if (canvas.height !== pixels.height) canvas.height = pixels.height;
    const frame: StageFrame = { width, height, dpr, active, reducedMotion };
    const paint = () => {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      context.save();
      draw(context, frame);
      context.restore();
    };
    paint();
    return clock?.subscribe(paint);
  }, [draw, clock, measured, active, width, height, dpr, reducedMotion]);

  return (
    <figure
      aria-label={label}
      className={`relative w-full min-w-0 overflow-hidden rounded-lg border border-panel-border bg-panel-bg ${className}`}
    >
      <div ref={areaRef} className="absolute inset-0">
        {draw && (
          <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
        )}
        {typeof children === "function"
          ? measured && children({ width, height, dpr, active, reducedMotion })
          : children}
      </div>
      <figcaption className="sr-only" aria-live="polite" aria-atomic="true">
        {settledDescription}
      </figcaption>
    </figure>
  );
}
