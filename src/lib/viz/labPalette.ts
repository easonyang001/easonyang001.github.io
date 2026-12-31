import { magmaColor } from "./magma";

/**
 * Semantic data colours for Lab visualisations (lab redesign plan 4.2).
 * Every value is an existing token in tailwind.config.js. Categories must
 * also differ by shape (circle / triangle), never by colour alone.
 */
export const labPalette = {
  /** Category A / current state: accent-hover */
  categoryA: "#A78BFA",
  /** Category B / comparison: magma-4 */
  categoryB: "#FE9F6D",
  /** Target / optimal solution: text-primary */
  target: "#F8FAFC",
  /** Rejected / history / secondary: text-secondary */
  rejected: "#94A3B8",
  /** Continuous quantity (heatmap, probability), t in [0, 1]: magma scale */
  continuous: magmaColor,
} as const;
