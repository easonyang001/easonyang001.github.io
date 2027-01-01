// @vitest-environment jsdom
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LabSegmented } from "./LabSegmented.tsx";
import { LabSlider } from "./LabSlider.tsx";
import { Readout } from "./Readout.tsx";

let host: HTMLDivElement;
let root: Root;
const render = (node: ReactNode) => act(() => root.render(node));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("LabSlider", () => {
  it("is labelled, speaks a formatted value, and reports numbers", () => {
    const onChange = vi.fn();
    render(
      <LabSlider label="Theta" value={90} min={0} max={180} onChange={onChange} format={(v) => `${v}°`} valueText={(v) => `${v} degrees`} />,
    );
    const input = host.querySelector("input")!;
    expect(input.labels?.[0].textContent).toBe("Theta");
    expect(input.getAttribute("aria-valuetext")).toBe("90 degrees");
    expect(host.textContent).toContain("90°");

    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "91");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith(91);
  });
});

describe("LabSegmented", () => {
  it("is a named radio group with named options", () => {
    const onChange = vi.fn();
    const options = [
      { value: "global", label: "Global" },
      { value: "local", label: "Local" },
    ] as const;
    render(<LabSegmented label="Cost" options={options} value="global" onChange={onChange} />);
    const group = host.querySelector('[role="radiogroup"]')!;
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("Cost");
    const radios = [...host.querySelectorAll("input")];
    expect(radios.map((r) => r.labels?.[0].textContent)).toEqual(["Global", "Local"]);
    expect(radios.map((r) => r.checked)).toEqual([true, false]);
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);

    act(() => radios[1].click());
    expect(onChange).toHaveBeenCalledWith("local");
  });
});

describe("Readout", () => {
  it("shows every value but announces at most once per second, ending on the latest", () => {
    const show = (value: string) => render(<Readout label="Energy" value={value} unit="Ha" />);
    show("0");
    const live = host.querySelector('[aria-live="polite"]')!;
    const announcements: string[] = [];
    let last = live.textContent;
    for (let i = 1; i <= 25; i += 1) {
      show(String(i));
      expect(host.querySelector(".readout")!.textContent).toBe(`${i}Ha`);
      act(() => vi.advanceTimersByTime(100));
      if (live.textContent !== last) announcements.push((last = live.textContent)!);
    }
    expect(announcements.length).toBeLessThanOrEqual(3);
    act(() => vi.advanceTimersByTime(1000));
    expect(live.textContent).toBe("Energy: 25 Ha");
  });
});
