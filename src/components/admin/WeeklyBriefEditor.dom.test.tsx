// @vitest-environment jsdom
import { act, useState, type FormEvent } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseWeeklyBrief, serializeWeeklyBrief, WEEKLY_BRIEF_FORMAT } from "../../lib/news/weeklyBrief.ts";
import WeeklyBriefEditor from "./WeeklyBriefEditor.tsx";

const translation = (deepDiveSummary?: string) => ({
  title: "[SAMPLE] title",
  summary: "[SAMPLE] summary",
  deepDiveSummary,
  sections: { weeklyNews: "News", selectedPapers: "Papers", literatureDeepDive: "Deep dive" },
});

let root: Root;
let host: HTMLDivElement;
/** What the page would send on save. */
let content: string;

const submitted = vi.fn((event: FormEvent) => event.preventDefault());

function Harness() {
  const [value, setValue] = useState(content);
  content = value;
  return (
    <form onSubmit={submitted}>
      <WeeklyBriefEditor brief={parseWeeklyBrief(value, { forEditing: true })!} disabled={false} onChange={setValue} />
    </form>
  );
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  content = serializeWeeklyBrief({
    format: WEEKLY_BRIEF_FORMAT,
    contentType: "markdown",
    translations: { "zh-TW": translation("原本的摘要"), en: translation("English intro"), fr: translation() },
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const field = () => {
  const label = [...host.querySelectorAll("label")].find((l) => l.textContent === "論文精讀摘要")!;
  return document.getElementById(label.htmlFor) as HTMLTextAreaElement;
};
const description = () =>
  field()
    .getAttribute("aria-describedby")!
    .split(" ")
    .map((id) => document.getElementById(id)!.textContent)
    .join(" ");
const type = (value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), value);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const saved = () => parseWeeklyBrief(content)!.translations;

it("edits the selected language only", () => {
  expect(field().value).toBe("原本的摘要");
  type("新的摘要");
  expect(saved()["zh-TW"].deepDiveSummary).toBe("新的摘要");
  expect(saved().en.deepDiveSummary).toBe("English intro");
  expect(description()).toContain("4／300 字");
});

it("changes the language without submitting the form around it", () => {
  act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "English")!.click());
  expect(field().value).toBe("English intro");
  expect(submitted).not.toHaveBeenCalled();
});

it("keeps the brief valid when the field is cleared", () => {
  type("");
  expect(saved()["zh-TW"]).not.toHaveProperty("deepDiveSummary");
  expect(field().value).toBe("");
});

it.each([
  ["見https://example.test", "請移除：連結或網址"],
  ["**重點**", "請移除：Markdown 語法"],
  ["成本 $5", "請移除：公式或 $ 符號"],
  ["字".repeat(301), "請縮短到 300 字以內"],
])("explains why %j is not accepted", (value, message) => {
  type(value);
  expect(field().getAttribute("aria-invalid")).toBe("true");
  expect(description()).toContain(message);
  type("字".repeat(300));
  expect(field().getAttribute("aria-invalid")).not.toBe("true");
});

it("edits the question title with a limit per language, and removes it when cleared", () => {
  const input = () => {
    const label = [...host.querySelectorAll("label")].find((l) => l.textContent === "問句標題")!;
    return document.getElementById(label.htmlFor) as HTMLInputElement;
  };
  const typeTitle = (value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), value);
      input().dispatchEvent(new Event("input", { bubbles: true }));
    });
  const hint = () => document.getElementById(`${input().id}-hint`)!.textContent;
  const error = () => document.getElementById(`${input().id}-error`)?.textContent;

  typeTitle("更短的電路？");
  expect(saved()["zh-TW"].questionTitle).toBe("更短的電路？");
  expect(saved().en).not.toHaveProperty("questionTitle");
  expect(hint()).toContain("6／36 字");
  expect(error()).toBeUndefined();
  typeTitle("更短的電路");
  expect(error()).toBe("請用問號結尾。");
  typeTitle(`${"字".repeat(36)}？`);
  expect(error()).toBe("請縮短到 36 字以內。");
  typeTitle("");
  expect(saved()["zh-TW"]).not.toHaveProperty("questionTitle");
  expect(error()).toBeUndefined();

  act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "English")!.click());
  expect(hint()).toContain("0／60 字");
});

it("stays a form when the title is cleared, and publishing validation still fails", () => {
  const label = [...host.querySelectorAll("label")].find((l) => l.textContent === "標題")!;
  const input = document.getElementById(label.htmlFor) as HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(input.isConnected).toBe(true);
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(`${input.id}-error`)!.textContent).toBe("必填");
  expect(parseWeeklyBrief(content, { forEditing: true })).not.toBeNull();
  expect(parseWeeklyBrief(content)).toBeNull();
});
