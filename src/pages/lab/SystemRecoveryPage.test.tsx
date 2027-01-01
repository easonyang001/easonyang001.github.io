// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readLabProgress } from "../../lib/lab/progress.ts";
import SystemRecoveryPage from "./SystemRecoveryPage.tsx";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  window.localStorage.clear();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("marks the challenge complete only once the recovery job has finished", () => {
  act(() => root.render(<MemoryRouter><SystemRecoveryPage /></MemoryRouter>));
  const run = [...host.querySelectorAll("button")].find((button) => button.textContent === "Run quantum job")!;
  act(() => run.click());
  expect(readLabProgress("system-recovery")).toBeNull();

  act(() => vi.advanceTimersByTime(6000));
  expect(host.textContent).toContain("CLASSICAL RESULT");
  expect(readLabProgress("system-recovery")?.completed).toBe(true);
  expect(host.querySelector('a[href="/lab/qubo"]')).not.toBeNull();
});
