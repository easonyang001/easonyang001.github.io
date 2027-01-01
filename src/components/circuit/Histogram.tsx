import { labPalette } from "../../lib/viz/labPalette.ts";

interface HistogramProps {
  basisLabels: string[];
  probabilities: number[];
  width: number;
  height: number;
}

const AXIS_W = 32;
const TOP = 18;
const MAX_BAR_W = 96;
const CHAR_W = 7;

/** Every outcome fits the given width; narrow slots turn their labels upright. */
export default function Histogram({ basisLabels, probabilities, width, height }: HistogramProps) {
  const slot = (width - AXIS_W) / basisLabels.length;
  const ketWidth = (basisLabels[0].length + 2) * CHAR_W;
  const upright = ketWidth + 4 > slot;
  const labelHeight = upright ? basisLabels[0].length * CHAR_W + 6 : 20;
  const base = height - labelHeight;
  const plot = Math.max(0, base - TOP);
  const barWidth = Math.min(MAX_BAR_W, slot * 0.7);

  return (
    <svg width={width} height={height} aria-hidden="true" className="block font-mono" fontSize="11">
      <g fill={labPalette.rejected}>
        <text x={0} y={TOP + 4}>P 1</text>
        <text x={14} y={base + 4}>0</text>
      </g>
      <path
        d={`M${AXIS_W} ${TOP}H${width}`}
        stroke={labPalette.rejected}
        strokeOpacity="0.25"
        strokeDasharray="2 4"
      />
      <path d={`M${AXIS_W} ${base}H${width}`} stroke={labPalette.rejected} strokeOpacity="0.6" />
      {basisLabels.map((label, i) => {
        const p = probabilities[i];
        const x = AXIS_W + slot * (i + 0.5);
        // Sixteen equal outcomes on a phone would otherwise be under 2px.
        const barHeight = p >= 0.005 ? Math.max(2, p * plot) : 0;
        const value = slot >= 48 ? p.toFixed(4) : `${Math.round(p * 100)}%`;
        return (
          <g key={label}>
            <rect
              x={x - barWidth / 2}
              y={base - barHeight}
              width={barWidth}
              height={barHeight}
              fill={labPalette.categoryA}
            />
            {/* Zeros stay unlabelled; the state list below has every value. */}
            {p >= 0.005 && slot >= value.length * CHAR_W && (
              <text x={x} y={base - barHeight - 5} textAnchor="middle" fill={labPalette.target}>
                {value}
              </text>
            )}
            {upright ? (
              <text
                transform={`translate(${x + 4} ${height}) rotate(-90)`}
                fill={labPalette.rejected}
              >
                {label}
              </text>
            ) : (
              <text x={x} y={height - 4} textAnchor="middle" fill={labPalette.rejected}>
                |{label}⟩
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
