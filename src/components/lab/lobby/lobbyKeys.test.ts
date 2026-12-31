import { expect, it } from "vitest";
import { lobbyOwnsKey } from "./lobbyKeys.ts";

const outside = { engaged: false, focusInside: false, onControl: false, modified: false };
const focused = { ...outside, focusInside: true };
const engaged = { ...focused, engaged: true };

it("leaves the page alone until the stage has focus", () => {
  for (const key of ["Tab", " ", "e", "w", "Escape", "ArrowLeft"]) expect(lobbyOwnsKey(key, outside)).toBe(false);
});

it("never traps Tab or page scrolling on a focused stage", () => {
  for (const key of ["Tab", "Enter", "ArrowUp", "ArrowDown"]) expect(lobbyOwnsKey(key, focused)).toBe(false);
  for (const key of ["w", "e", " ", "Escape", "ArrowLeft"]) expect(lobbyOwnsKey(key, focused)).toBe(true);
});

it("lets a focused button keep Space", () => {
  expect(lobbyOwnsKey(" ", { ...focused, onControl: true })).toBe(false);
});

it("takes every key while engaged, except browser shortcuts", () => {
  expect(lobbyOwnsKey("Tab", engaged)).toBe(true);
  expect(lobbyOwnsKey("r", { ...engaged, modified: true })).toBe(false);
});
