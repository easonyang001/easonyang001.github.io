import { describe, expect, it } from "vitest";
import config from "../../../tailwind.config.js";
import { labPalette } from "./labPalette";

// Tailwind types `colors` as a theme callback union; this config is a plain object.
const colors = config.theme!.extend!.colors as unknown as {
  "accent-hover": string;
  accent2: string;
  text: { primary: string; secondary: string };
  magma: Record<string, string>;
};
const toHex = (rgb: string) =>
  "#" +
  rgb
    .match(/\d+/g)!
    .map((n) => Number(n).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

const { continuous, ...solid } = labPalette;
const resolved: string[] = [
  ...Object.values(solid),
  ...Object.keys(colors.magma).map((_, i, all) => toHex(continuous(i / (all.length - 1)))),
];

describe("labPalette", () => {
  it("maps each solid alias to its planned token", () => {
    expect(solid).toEqual({
      categoryA: colors["accent-hover"],
      categoryB: colors.magma[4],
      target: colors.text.primary,
      rejected: colors.text.secondary,
    });
  });

  it("samples the magma tokens for continuous values", () => {
    expect(resolved.slice(Object.keys(solid).length)).toEqual(Object.values(colors.magma));
  });

  it("never uses accent2", () => {
    for (const value of resolved) expect(value.toUpperCase()).not.toBe(colors.accent2.toUpperCase());
  });
});
