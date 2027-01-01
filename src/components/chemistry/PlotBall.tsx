import { labPalette } from "../../lib/viz/labPalette.ts";

interface PlotBallProps {
  x: number;
  y: number;
  /** Top edge of the plot. An energy above it shows as an arrowhead there. */
  top: number;
}

/** The current trial state. */
export default function PlotBall({ x, y, top }: PlotBallProps) {
  const style = { fill: labPalette.categoryA, stroke: "#020617", strokeWidth: 2 };
  return y < top ? (
    <path d={`M${x} ${top}l7 12h-14Z`} {...style} />
  ) : (
    <circle cx={x} cy={y} r="8" {...style} />
  );
}
