import { describe, expect, it } from "vitest";
import { lobbyCapability, resolveLobbyView, type LobbyCapabilityInput } from "./lobbyCapability.ts";

const desktop: LobbyCapabilityInput = {
  webgl: true,
  reducedMotion: false,
  saveData: false,
  finePointer: true,
  viewportWidth: 1440,
  view: "3d",
};

describe("lobbyCapability", () => {
  it("loads the scene when every condition holds", () => {
    expect(lobbyCapability(desktop)).toEqual({ load3d: true, offer3d: true, reason: "ready" });
  });

  it.each([
    ["no WebGL", { webgl: false }, "no-webgl", false],
    ["reduced motion", { reducedMotion: true }, "reduced-motion", false],
    ["saveData", { saveData: true }, "save-data", false],
    ["a coarse pointer", { finePointer: false }, "coarse-pointer", false],
    ["a viewport under 768px", { viewportWidth: 767 }, "narrow-viewport", false],
    ["the path list being chosen", { view: "path" }, "path-chosen", true],
    ["WebGL not probed yet", { webgl: null }, "checking", true],
  ] as const)("does not load with %s", (_, change, reason, offer3d) => {
    expect(lobbyCapability({ ...desktop, ...change })).toEqual({ load3d: false, offer3d, reason });
  });

  it("accepts exactly 768px", () => {
    expect(lobbyCapability({ ...desktop, viewportWidth: 768 }).load3d).toBe(true);
  });

  it("does not offer 3D to a device that cannot run it, whatever was chosen", () => {
    expect(lobbyCapability({ ...desktop, view: "path", reducedMotion: true }).offer3d).toBe(false);
  });
});

describe("resolveLobbyView", () => {
  it.each([
    [null, null, "3d"],
    [null, "path", "path"],
    ["path", "3d", "path"],
    ["path", null, "path"],
    ["other", null, "3d"],
    [null, "garbage", "3d"],
  ] as const)("query %s and stored %s give %s", (query, stored, view) => {
    expect(resolveLobbyView(query, stored)).toBe(view);
  });
});
