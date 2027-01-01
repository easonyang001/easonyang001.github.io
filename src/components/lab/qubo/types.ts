/** A cell of Q: an off-diagonal cell is an edge of the graph, a diagonal one is a node. */
export interface Link {
  row: number;
  col: number;
}

export const sameLink = (a: Link | null, row: number, col: number) => a?.row === row && a.col === col;

/** "+2", "−3.5", "0": a true minus sign, and no trailing zeros. */
export function formatSigned(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? "0" : `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)}`;
}

/** Like `toFixed(2)` with a true minus sign. */
export function formatEnergy(value: number): string {
  const text = Math.abs(value).toFixed(2);
  return value < 0 && text !== "0.00" ? `−${text}` : text;
}
