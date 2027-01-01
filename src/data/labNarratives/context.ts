// Safe reads from the live tool state a page passes to its narrative.
export function numberFrom(ctx: Record<string, unknown>, key: string, fallback = 0): number {
  const value = ctx[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function stringFrom(ctx: Record<string, unknown>, key: string, fallback = ""): string {
  const value = ctx[key];
  return typeof value === "string" ? value : fallback;
}

export function boolFrom(ctx: Record<string, unknown>, key: string, fallback = false): boolean {
  const value = ctx[key];
  return typeof value === "boolean" ? value : fallback;
}
