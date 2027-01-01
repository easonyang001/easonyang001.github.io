// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminApp from "./AdminApp.tsx";

const PR_URL = "https://example.test/pull/1";
const DRAFT: Record<string, unknown> = {
  id: "abc",
  week_label: "2026-W01",
  title: "[SAMPLE] Brief",
  content_md: "[SAMPLE] text",
  status: "draft",
  sources: [],
  qa_report: null,
  paper_intelligence: null,
};

const APPROVED = {
  status: "approved",
  reviewed_by: "sample",
  reviewed_at: "2027-01-01T01:00:00Z",
  published_at: null,
  pr_number: 1,
  pr_url: PR_URL,
};

const report = (patch = {}) => ({
  status: "pass",
  score: 0.9,
  unsupported_claims: [],
  numerical_mismatches: [],
  missing_caveats: [],
  overclaiming: [],
  other_issues: [],
  summary: "[SAMPLE] summary",
  ...patch,
});
const PAPER = {
  research_question: "[SAMPLE] question",
  motivation: "",
  core_contribution: "",
  method: { core_idea: "", quantum_component: "", classical_component: "" },
  experiments: { datasets: [], baselines: [], metrics: [], hardware_or_simulator: "" },
  key_results: [],
  limitations: [],
  unsupported_or_weak_claims: [],
  evidence: [],
};

let draft: Record<string, unknown>;
let saves: unknown[];
let answerSave: () => Response | Promise<Response>;
let root: Root;
let host: HTMLDivElement;
let approvals: number;
/** Answers the approve request that is in flight. */
let answerApproval: (response: Response) => void;
let failReload: boolean;
let checks: number;
let answerCheck: () => Response;
let previews: unknown[];
let answerPreview: () => Response;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // jsdom does not implement modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  approvals = 0;
  failReload = false;
  checks = 0;
  answerCheck = () => Response.json(APPROVED);
  previews = [];
  answerPreview = () => Response.json({ entries: [] });
  draft = DRAFT;
  saves = [];
  // Like the backend, which answers a save without paper_intelligence.
  answerSave = () => Response.json({ ...draft, paper_intelligence: undefined });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (url.endsWith("/approve")) {
      approvals += 1;
      return new Promise<Response>((resolve) => (answerApproval = resolve));
    }
    if (url.endsWith("/status")) {
      checks += 1;
      return answerCheck();
    }
    if (url.endsWith("/reopen")) return Response.json({ ...draft, status: "draft", reviewed_by: null, reviewed_at: null });
    if (approvals > 0 && failReload) return Response.json({ error: "Internal error" }, { status: 500 });
    if (url.endsWith("/preview")) {
      previews.push(JSON.parse(init.body as string));
      return answerPreview();
    }
    if (init.method === "PATCH") {
      saves.push(JSON.parse(init.body as string));
      return answerSave();
    }
    return Response.json(draft);
  });
  localStorage.setItem("mrama-admin-session-token", "token");
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function open() {
  const router = createMemoryRouter([{ path: "/admin/*", element: <AdminApp /> }], {
    initialEntries: ["/admin/news-drafts/abc"],
  });
  await act(async () => root.render(<RouterProvider router={router} />));
}
const button = (label: string, within = "form") =>
  [...host.querySelectorAll<HTMLButtonElement>(`${within} button`)].find((b) => b.textContent === label);
const approveButton = () => button("核准並發布")!;
const dialog = () => host.querySelector("dialog");
const confirm = () => act(async () => button("核准並發布", "dialog")!.click());
/** Without unsaved edits, the dialog opens at once. */
const approve = async () => {
  await act(async () => approveButton().click());
  await confirm();
};
const saveStatus = () => host.querySelector('form .sticky [role="status"]')?.textContent;
const type = (value: string) =>
  act(async () => {
    const field = host.querySelector("main textarea")!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
const pressSave = () =>
  act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true }));
  });

const TRANSLATION = {
  title: "[SAMPLE] Weekly",
  summary: "[SAMPLE] summary",
  sections: { weeklyNews: "[SAMPLE] news", selectedPapers: "[SAMPLE] papers", literatureDeepDive: "[SAMPLE] dive" },
};
const BRIEF = JSON.stringify({
  format: "mrama-weekly-brief-v1",
  contentType: "markdown",
  translations: { "zh-TW": TRANSLATION, en: TRANSLATION, fr: TRANSLATION },
});

describe("approving a news draft", () => {
  it("sends one request for two clicks before the page re-renders", async () => {
    await open();
    await act(async () => approveButton().click());
    await act(async () => {
      const yes = button("核准並發布", "dialog")!;
      yes.click();
      yes.click();
    });
    expect(approvals).toBe(1);
  });

  it("asks first, and does nothing when cancelled", async () => {
    await open();
    approveButton().focus();
    await act(async () => approveButton().click());
    expect(dialog()!.textContent).toContain("核准並發布？");
    expect(approvals).toBe(0);
    await act(async () => button("取消", "dialog")!.click());
    expect(dialog()).toBeNull();
    expect(approvals).toBe(0);
    expect(document.activeElement).toBe(approveButton());
  });

  it("lists the week, the entries, the languages and the QA results", async () => {
    draft = {
      ...DRAFT,
      content_md: BRIEF,
      qa_report: { "zh-TW": report(), en: report({ unsupported_claims: ["[SAMPLE] claim"] }) },
    };
    await open();
    await act(async () => approveButton().click());
    expect([...dialog()!.querySelectorAll("dl > div")].map((row) => row.textContent)).toEqual([
      "週次2026-W01",
      "將發布的條目（2）[SAMPLE] Weekly論文精讀｜[SAMPLE] Weekly",
      "語言中文、English、Français",
      "QA 檢查中文 檢查通過English 需檢查Français 無報告",
    ]);
  });

  it("lists one entry for a draft without translations", async () => {
    await open();
    await act(async () => approveButton().click());
    expect(dialog()!.textContent).toContain("將發布的條目（1）[SAMPLE] Brief");
    expect(dialog()!.textContent).toContain("單一版本");
  });

  it("saves unsaved edits before asking", async () => {
    await open();
    await type("edited");
    let respond!: (response: Response) => void;
    answerSave = () => new Promise((resolve) => (respond = resolve));
    await act(async () => approveButton().click());
    expect(saves).toEqual([{ title: "[SAMPLE] Brief", content_md: "edited" }]);
    expect(dialog()).toBeNull();
    // Nothing can be typed that would then be missing from what is published.
    expect(host.querySelector("main textarea")).toHaveProperty("disabled", true);

    await act(async () => respond(Response.json(draft)));
    expect(dialog()).not.toBeNull();
    expect(approvals).toBe(0);
    await confirm();
    expect(approvals).toBe(1);
    expect(saves).toHaveLength(1);
  });

  it("does not ask or approve when saving fails", async () => {
    await open();
    await type("edited");
    answerSave = () => Response.json({ error: "Failed to update news draft" }, { status: 502 });
    await act(async () => approveButton().click());
    expect(dialog()).toBeNull();
    expect(approvals).toBe(0);
    expect(saveStatus()).toBe("儲存失敗");
    expect(host.querySelector("main textarea")).toMatchObject({ value: "edited", disabled: false });
    expect(approveButton().disabled).toBe(false);
  });

  it("disables the button while in flight and allows a retry after a failure", async () => {
    await open();
    await approve();
    const busy = button("處理中…")!;
    expect(busy.disabled).toBe(true);
    await act(async () => busy.click());
    expect(approvals).toBe(1);

    await act(async () => answerApproval(Response.json({ error: "Internal error" }, { status: 500 })));
    expect(approveButton().disabled).toBe(false);
    await approve();
    expect(approvals).toBe(2);
  });

  it("stays disabled once the PR is open, even if reloading the draft fails", async () => {
    failReload = true;
    await open();
    await approve();
    await act(async () => answerApproval(Response.json({ prUrl: PR_URL })));
    expect(host.querySelector(`a[href="${PR_URL}"]`)).not.toBeNull();
    expect(approveButton().disabled).toBe(true);
  });
});

describe("following the pull request", () => {
  const check = () => button("重新檢查");
  const clickCheck = () =>
    act(async () => {
      check()!.focus();
      check()!.click();
    });
  const returnToTab = () => act(async () => document.dispatchEvent(new Event("visibilitychange")));

  it("shows the draft as being published right after approving", async () => {
    await open();
    await approve();
    draft = { ...DRAFT, ...APPROVED };
    await act(async () => answerApproval(Response.json({ prUrl: PR_URL, prNumber: 1 })));
    expect(host.querySelector("form")!.textContent).toContain("發布中");
    expect([...host.querySelectorAll(`a[href="${PR_URL}"]`)].map((a) => a.textContent)).toEqual(["PR #1"]);
    expect(approveButton()).toBeUndefined();
    expect(checks).toBe(0);
  });

  it("says when it is still open, and published once merged", async () => {
    draft = { ...DRAFT, ...APPROVED };
    await open();
    await clickCheck();
    expect(host.textContent).toContain("尚未合併");
    expect(document.activeElement).toBe(check());

    answerCheck = () => Response.json({ ...APPROVED, status: "published", published_at: "2027-01-01T02:00:00Z" });
    await clickCheck();
    expect(check()).toBeUndefined();
    expect(document.activeElement!.textContent).toContain("已發布");
    expect(host.querySelector("main textarea")).toHaveProperty("disabled", true);
  });

  it("opens the draft for review again when the pull request was closed, and says why", async () => {
    draft = { ...DRAFT, ...APPROVED };
    answerCheck = () => Response.json({ ...APPROVED, status: "draft", reviewed_by: null, reviewed_at: null });
    await open();
    await clickCheck();
    expect(document.activeElement!.textContent).toContain("PR #1 已關閉，沒有合併");
    expect(host.querySelector("main textarea")).toHaveProperty("disabled", false);
    expect(approveButton().disabled).toBe(false);
  });

  it("checks once on returning to the tab, only while publishing", async () => {
    draft = { ...DRAFT, ...APPROVED };
    answerCheck = () => Response.json({ ...APPROVED, status: "published" });
    await open();
    await returnToTab();
    expect(checks).toBe(1);
    await returnToTab();
    expect(checks).toBe(1);
  });

  it("reports a failed check and can try again", async () => {
    draft = { ...DRAFT, ...APPROVED };
    answerCheck = () => Response.json({ error: "無法檢查發布狀態，請稍後再試。" }, { status: 502 });
    await open();
    await clickCheck();
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("無法檢查發布狀態");
    expect(check()!.disabled).toBe(false);
  });

  it("reopens a rejected draft", async () => {
    draft = { ...DRAFT, status: "rejected", reviewed_by: "sample", reviewed_at: "2027-01-01T01:00:00Z" };
    await open();
    await act(async () => button("重新開啟")!.click());
    expect(host.querySelector("main textarea")).toHaveProperty("disabled", false);
    expect(approveButton().disabled).toBe(false);
  });
});

const headings = () => [...host.querySelectorAll("main h2")].map((h) => h.textContent);
const qa = () => host.querySelector('[aria-labelledby="qa-heading"]')!;
const languages = () =>
  [...qa().querySelectorAll("details")].map((d) => [d.querySelector("summary")!.textContent, d.open]);

describe("the order of the page", () => {
  it("puts the QA report first, then the editor, then evidence and sources", async () => {
    await open();
    expect(headings()).toEqual(["QA 報告", "內容", "證據", "來源（0）"]);
  });

  it("opens only the languages that need a look, and marks unsupported claims", async () => {
    draft = {
      ...DRAFT,
      qa_report: {
        "zh-TW": report({ status: "needs_review", score: 0.6, unsupported_claims: ["[SAMPLE] claim"] }),
        en: report(),
      },
    };
    await open();
    expect(languages()).toEqual([
      ["中文需檢查0.60 分", true],
      ["English檢查通過0.90 分", false],
    ]);
    expect(qa().querySelector(".border-warning.bg-surface")!.textContent).toBe("沒有來源支持的說法（1）[SAMPLE] claim");
    expect(qa().textContent).toContain("Français無報告");
  });

  it("does not call a report with an unsupported claim a pass", async () => {
    draft = { ...DRAFT, qa_report: { en: report({ unsupported_claims: ["[SAMPLE] claim"] }) } };
    await open();
    expect(languages()).toEqual([["English需檢查0.90 分", true]]);
  });

  it.each([null, {}])("says so when there is no report: %j", async (qa_report) => {
    draft = { ...DRAFT, qa_report };
    await open();
    expect(qa().textContent).toContain("這份草稿沒有 QA 報告");
  });
});

describe("saving a news draft", () => {
  it("saves on Ctrl+S and keeps the evidence on the page", async () => {
    draft = { ...DRAFT, paper_intelligence: PAPER };
    await open();
    await type("[SAMPLE] edited");
    expect(saveStatus()).toBe("未儲存的變更");
    await pressSave();
    expect(saves).toEqual([{ title: "[SAMPLE] Brief", content_md: "[SAMPLE] edited" }]);
    expect(saveStatus()).toMatch(/^已儲存 \d\d:\d\d$/);
    expect(host.textContent).toContain("[SAMPLE] question");
  });

  it("still counts what was typed while a save was on its way", async () => {
    await open();
    await type("one");
    let respond!: (response: Response) => void;
    answerSave = () => new Promise((resolve) => (respond = resolve));
    await pressSave();
    expect(saveStatus()).toBe("儲存中…");
    expect(approveButton().disabled).toBe(true);
    await pressSave();
    expect(saves).toHaveLength(1);
    await type("two");
    await act(async () => respond(Response.json(draft)));
    expect(host.querySelector("main textarea")).toHaveProperty("value", "two");
    expect(saveStatus()).toBe("未儲存的變更");
  });

  it("reports a failure and keeps the edits", async () => {
    await open();
    await type("edited");
    answerSave = () => Response.json({ error: "Failed to update news draft" }, { status: 502 });
    await pressSave();
    expect(saveStatus()).toBe("儲存失敗");
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("無法儲存新聞草稿，請稍後再試");
    expect(host.querySelector("main textarea")).toHaveProperty("value", "edited");
  });

  it("does not save while an approval is in flight", async () => {
    await open();
    await approve();
    await pressSave();
    expect(saves).toEqual([]);
  });

  it("has no actions once the draft was reviewed", async () => {
    draft = { ...DRAFT, status: "rejected", reviewed_by: "sample", reviewed_at: "2027-01-01T01:00:00Z" };
    await open();
    expect(host.querySelector("h1")!.parentElement!.textContent).toContain("sample 審核於 2027-01-01 09:00");
    expect(host.querySelector("main textarea")).toHaveProperty("disabled", true);
    expect(button("儲存草稿")).toBeUndefined();
    expect(button("核准並發布")).toBeUndefined();
  });
});

describe("previewing a news draft", () => {
  const show = (label: string) => act(async () => button(label)!.click());
  const preview = () => host.querySelector<HTMLElement>("main article");
  const PUBLISHED = {
    title: "[SAMPLE] published",
    summary: "[SAMPLE] lead",
    sections: {
      weeklyNews: "<p>News <strong>zh</strong></p>",
      selectedPapers: "<p>[SAMPLE] papers</p>",
      literatureDeepDive: "<p>[SAMPLE] dive</p>",
    },
  };
  const published = (weeklyNews: string) => ({
    ...PUBLISHED,
    sections: { ...PUBLISHED.sections, weeklyNews },
  });
  const entries = [
    {
      title: PUBLISHED.title,
      summary: PUBLISHED.summary,
      content: JSON.stringify({
        format: "mrama-weekly-brief-v1",
        contentType: "html",
        translations: {
          "zh-TW": PUBLISHED,
          en: published("<p>News $x_i$</p><img src=x onerror=alert(1)>"),
          fr: published("<p>Actu</p>"),
        },
      }),
    },
    {
      title: "論文精讀｜[SAMPLE] published",
      summary: "[SAMPLE] deep dive lead",
      content: JSON.stringify({
        format: "mrama-deep-dive-v1",
        contentType: "html",
        translations: {
          "zh-TW": { title: "論文精讀｜[SAMPLE] published", summary: "[SAMPLE] lead", content: "<p>[SAMPLE] dive</p>" },
          en: { title: "Paper Deep Dive | [SAMPLE]", summary: "[SAMPLE] English lead", content: "<p>[SAMPLE] dive</p>" },
        },
      }),
    },
  ];

  it("sends the unsaved text and shows the HTML of each language, with formulas", async () => {
    draft = { ...DRAFT, content_md: BRIEF };
    answerPreview = () => Response.json({ entries });
    await open();
    await type("[SAMPLE] edited summary");
    await show("預覽");
    expect(previews).toHaveLength(1);
    expect(previews[0]).toMatchObject({ content_md: expect.stringContaining("[SAMPLE] edited summary") });
    expect(saves).toEqual([]);
    expect(saveStatus()).toBe("未儲存的變更");
    expect(preview()!.querySelector("h3")!.textContent).toBe("[SAMPLE] published");
    expect(preview()!.querySelector("strong")!.textContent).toBe("zh");
    expect(host.textContent).toContain("論文精讀｜[SAMPLE] published");
    expect(host.querySelector("main textarea")!.closest("[hidden]")).not.toBeNull();

    await act(async () =>
      host.querySelector('[aria-label="預覽的語言"]')!.querySelectorAll("button")[1].click(),
    );
    expect(preview()!.lang).toBe("en");
    expect(host.textContent).toContain("Paper Deep Dive | [SAMPLE][SAMPLE] English lead");
    await act(async () => vi.waitFor(() => expect(preview()!.querySelector(".katex")).not.toBeNull(), 10_000));
    expect(preview()!.querySelector("[onerror]")).toBeNull();

    await show("編輯");
    expect(preview()).toBeNull();
    expect(host.querySelector("main textarea")).toHaveProperty("value", "[SAMPLE] edited summary");
  });

  it("shows an article without translations", async () => {
    answerPreview = () => Response.json({ entries: [{ title: "[SAMPLE]", summary: "lead", content: "<p>body</p>" }] });
    await open();
    await show("預覽");
    expect(previews).toEqual([{ title: "[SAMPLE] Brief", content_md: "[SAMPLE] text" }]);
    expect(preview()!.textContent).toBe("[SAMPLE]leadbody");
    expect(host.querySelector('[aria-label="預覽的語言"]')).toBeNull();
  });

  it("reports a failure and can try again", async () => {
    answerPreview = () => Response.json({ error: "Internal error" }, { status: 500 });
    await open();
    await show("預覽");
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("無法產生預覽");
    answerPreview = () => Response.json({ entries: [{ title: "[SAMPLE]", summary: "lead", content: "<p>body</p>" }] });
    await show("重試");
    expect(preview()).not.toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });
});
