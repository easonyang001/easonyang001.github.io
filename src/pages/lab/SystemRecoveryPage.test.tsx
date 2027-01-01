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

const renderPage = () => act(() => root.render(<MemoryRouter><SystemRecoveryPage /></MemoryRouter>));
const press = (label: string) => {
  const button = [...host.querySelectorAll("button")].find((item) => item.textContent?.trim() === label)!;
  act(() => button.click());
  act(() => vi.advanceTimersByTime(3000));
};
/** The labels the System board shows as done (every other row reads "Waiting"). */
const onlineSubsystems = () => {
  const title = [...host.querySelectorAll("div")].find((item) => item.textContent === "System board")!;
  return [...title.nextElementSibling!.children]
    .filter((row) => !row.textContent!.includes("Waiting"))
    .map((row) => row.textContent);
};

it("lights each step's own subsystem on the System board", () => {
  renderPage();
  expect(onlineSubsystems()).toEqual([]);

  const expected: string[] = [];
  const steps: Array<[string[], string]> = [
    [["Show me once"], "ION CONTROL"],
    [["Auto cool"], "MOTION CONTROL"],
    [["Do both for me"], "TRANSPORT"],
    [["Lock pulse", "Execute gate"], "GATE CONTROL"],
    [["Run 32 shots"], "READOUT"],
    [["Check cooling first"], "DIAGNOSE"],
  ];
  for (const [buttons, subsystem] of steps) {
    buttons.forEach(press);
    expected.push(subsystem);
    expect(onlineSubsystems()).toEqual(expected);
  }
  expect(readLabProgress("system-recovery")).toBeNull();

  Element.prototype.scrollIntoView = vi.fn();
  press("Open machine");
  expect(onlineSubsystems()).toEqual([...expected, "RECOVER"]);
  expect(readLabProgress("system-recovery")?.completed).toBe(true);
});

it("lights a later subsystem without lighting the ones before it", () => {
  renderPage();
  press("Auto cool");
  expect(onlineSubsystems()).toEqual(["MOTION CONTROL"]);
});

it("lights every subsystem after the full recovery shortcut", () => {
  renderPage();
  press("Run full recovery");
  act(() => vi.advanceTimersByTime(3000));
  expect(onlineSubsystems()).toHaveLength(7);
});

it("keeps the transport board outside the ion-trap map", () => {
  renderPage();
  const map = host.querySelector('button[aria-label="Gate A"]')!.parentElement!;
  const board = host.querySelector('[data-testid="transport-board"]')!;
  expect(board.textContent).toContain("Selected ion: Q1");
  expect(map.contains(board)).toBe(false);
});
