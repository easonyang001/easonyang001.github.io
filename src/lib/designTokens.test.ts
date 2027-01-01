import { describe, expect, it } from "vitest";
// @ts-ignore -- plain JS config without type declarations
import config from "../../tailwind.config.js";

const colors = (config as any).theme.extend.colors as Record<string, string>;

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("status color tokens", () => {
  for (const name of ["danger", "warning"]) {
    for (const bg of ["background", "surface"]) {
      it(`${name} on ${bg} meets AA`, () => {
        expect(contrast(colors[name], colors[bg])).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
