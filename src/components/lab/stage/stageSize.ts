/** Lab canvases never render above 2x, whatever the screen reports. */
export const MAX_STAGE_DPR = 2;

export function clampDpr(devicePixelRatio: number | undefined, max = MAX_STAGE_DPR): number {
  if (!devicePixelRatio || !Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) return 1;
  return Math.min(devicePixelRatio, max);
}

/** Backing-store size for a canvas shown at `width` x `height` CSS px. */
export function canvasPixels(width: number, height: number, dpr: number) {
  return {
    width: Math.max(1, Math.round(width * dpr)),
    height: Math.max(1, Math.round(height * dpr)),
  };
}
