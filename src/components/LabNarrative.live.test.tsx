// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LabNarrative, { VQC_NARRATIVE } from "./LabNarrative.tsx";

const config = { ...VQC_NARRATIVE, labSlug: undefined };
const steps = VQC_NARRATIVE.mission!.steps;
let host: HTMLDivElement;
let root: Root;

const render = (ctx: Record<string, unknown>, announceState = false) =>
  act(() =>
    root.render(
      <MemoryRouter>
        <LabNarrative config={config} ctx={ctx} announceState={announceState} />
      </MemoryRouter>,
    ),
  );
const live = () => host.querySelectorAll("[aria-live]");
const begin = () =>
  act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "Begin experiment")!.click());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it("announces the mission step but not tool state by default", () => {
  render({ epoch: 0, loss: 1 });
  expect(live()).toHaveLength(1);
  expect(live()[0].textContent).toBe("");

  begin();
  const spoken = live()[0].textContent;
  expect(spoken).toContain(`Step 1 of ${steps.length}: ${steps[0].title}`);

  render({ epoch: 0, loss: 0.9 });
  expect(live()[0].textContent).toBe(spoken);
});

it("keeps the state summary on pages that have no stage to speak it", () => {
  const ctx = { epoch: 3, loss: 0.5, accuracy: 0.8 };
  render(ctx, true);
  expect(live()).toHaveLength(1);
  expect(live()[0].textContent).toBe(VQC_NARRATIVE.screenReaderSummary!(ctx));
});
