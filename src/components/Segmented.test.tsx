// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { Segmented, SegmentedButton } from "./Segmented.tsx";

describe("SegmentedButton", () => {
  it("exposes the selected option through aria-pressed", () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    act(() =>
      root.render(
        <Segmented>
          <SegmentedButton active onClick={() => {}}>A</SegmentedButton>
          <SegmentedButton active={false} onClick={() => {}}>B</SegmentedButton>
          <SegmentedButton onClick={() => {}}>C</SegmentedButton>
        </Segmented>,
      ),
    );
    const pressed = [...host.querySelectorAll("button")].map((b) => b.getAttribute("aria-pressed"));
    expect(pressed).toEqual(["true", "false", "false"]);
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });
});
