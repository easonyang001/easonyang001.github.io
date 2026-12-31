// @vitest-environment jsdom
import { act, createRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Button from "./Button.tsx";
import Field from "./Field.tsx";
import InlineAlert from "./InlineAlert.tsx";
import Select from "./Select.tsx";
import StatusBadge from "./StatusBadge.tsx";
import Textarea from "./Textarea.tsx";
import TextInput from "./TextInput.tsx";

let root: Root;
let host: HTMLDivElement;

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

const render = (node: ReactNode) => act(() => root.render(node));
const control = () => host.querySelector<HTMLInputElement>("input, textarea, select")!;
const description = () =>
  (control().getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent);

describe("Field", () => {
  it.each([
    ["TextInput", <TextInput />],
    ["Textarea", <Textarea />],
    ["Select", <Select><option>論文</option></Select>],
  ])("labels a %s", (_, input) => {
    render(<Field label="標題">{input}</Field>);
    expect(host.querySelector("label")!.htmlFor).toBe(control().id);
    expect([...control().labels!].map((label) => label.textContent)).toEqual(["標題"]);
    expect(control().hasAttribute("aria-describedby")).toBe(false);
    expect(control().hasAttribute("aria-invalid")).toBe(false);
  });

  it("keeps the label attached when the control is given its own id", () => {
    render(<Field label="標題" id="title"><TextInput id="other" /></Field>);
    expect(control().id).toBe("title");
    expect(control().labels).toHaveLength(1);
  });

  it("gives each field its own id", () => {
    render(<><Field label="帳號"><TextInput /></Field><Field label="密碼"><TextInput type="password" /></Field></>);
    const ids = [...host.querySelectorAll("input")].map((input) => input.id);
    expect(new Set(ids).size).toBe(2);
  });

  it("links the error, the hint and the caller's own description", () => {
    render(
      <>
        <p id="extra">補充</p>
        <Field label="網址" hint="以 https:// 開頭" error="網址格式不正確" required>
          <TextInput aria-describedby="extra" />
        </Field>
      </>,
    );
    expect(description()).toEqual(["補充", "網址格式不正確", "以 https:// 開頭"]);
    expect(control().getAttribute("aria-invalid")).toBe("true");
    expect(control().getAttribute("aria-required")).toBe("true");
    expect(host.querySelector("label")!.textContent).toBe("網址（必填）");
  });

  it("clears the invalid state with the error", () => {
    render(<Field label="網址" error="網址格式不正確"><TextInput /></Field>);
    const id = control().id;
    render(<Field label="網址"><TextInput /></Field>);
    expect(control().id).toBe(id);
    expect(control().hasAttribute("aria-invalid")).toBe(false);
    expect(description()).toEqual([]);
  });
});

it("controls work without a Field and forward their ref", () => {
  const ref = createRef<HTMLInputElement>();
  render(<TextInput ref={ref} id="search" aria-label="搜尋" />);
  expect(ref.current).toBe(control());
  expect(control().id).toBe("search");
  expect(control().getAttribute("aria-label")).toBe("搜尋");
});

describe("Button", () => {
  it("does not submit a form unless asked to", () => {
    render(<><Button>取消</Button><Button type="submit">儲存</Button></>);
    expect([...host.querySelectorAll("button")].map((button) => button.type)).toEqual(["button", "submit"]);
  });

  it("ignores clicks while busy", () => {
    const onClick = vi.fn();
    render(<Button busy onClick={onClick}>儲存</Button>);
    const button = host.querySelector("button")!;
    button.click();
    expect(onClick).not.toHaveBeenCalled();
    expect(button.textContent).toBe("處理中…");
    render(<Button onClick={onClick}>儲存</Button>);
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("InlineAlert", () => {
  it.each([
    ["error", "alert", "錯誤", "text-danger"],
    ["warning", "status", "注意", "text-warning"],
    ["info", "status", "提示", "text-text-secondary"],
  ] as const)("%s uses role=%s", (tone, role, title, colour) => {
    render(<InlineAlert tone={tone}>內容</InlineAlert>);
    const alert = host.querySelector(`[role=${role}]`)!;
    expect(alert.textContent).toBe(`${title}內容`);
    expect(alert.classList.contains(colour)).toBe(true);
  });
});

it("StatusBadge shows its status as text and accepts other wording", () => {
  render(<StatusBadge status="needs_review" />);
  expect(host.textContent).toBe("需檢查");
  render(<StatusBadge status="draft" label="待審" />);
  expect(host.textContent).toBe("待審");
});
