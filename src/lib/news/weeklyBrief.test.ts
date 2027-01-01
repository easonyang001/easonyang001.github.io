import { describe, expect, it } from "vitest";
import { findMarkup, parseWeeklyBrief, serializeWeeklyBrief, WEEKLY_BRIEF_FORMAT, type WeeklyBriefDocument } from "./weeklyBrief.ts";

function makeBrief(): WeeklyBriefDocument {
  const translation = (title: string) => ({
    title,
    summary: "Summary",
    sections: { weeklyNews: "News", selectedPapers: "Papers", literatureDeepDive: "Deep dive" },
  });
  return {
    format: WEEKLY_BRIEF_FORMAT,
    contentType: "html",
    translations: { "zh-TW": translation("中文"), en: translation("English"), fr: translation("Francais") },
  };
}

describe("parseWeeklyBrief", () => {
  it("parses a complete brief", () => {
    expect(parseWeeklyBrief(serializeWeeklyBrief(makeBrief()))?.translations.en.title).toBe("English");
  });

  it("returns null for legacy HTML", () => {
    expect(parseWeeklyBrief("<p>Legacy article</p>")).toBeNull();
  });

  it("rejects an incomplete translation", () => {
    const brief = makeBrief();
    brief.translations.fr.sections.selectedPapers = "";
    expect(parseWeeklyBrief(JSON.stringify(brief))).toBeNull();
  });

  it("parses a brief with no conceptOfTheWeek (backward compat with already-published articles)", () => {
    const brief = makeBrief();
    expect(parseWeeklyBrief(JSON.stringify(brief))?.translations.en.conceptOfTheWeek).toBeUndefined();
  });

  it("parses a brief with a valid conceptOfTheWeek", () => {
    const brief = makeBrief();
    brief.translations.en.conceptOfTheWeek = "## In One Sentence\nA concept.";
    expect(parseWeeklyBrief(JSON.stringify(brief))?.translations.en.conceptOfTheWeek).toBe(
      "## In One Sentence\nA concept."
    );
  });

  it("rejects a present-but-empty conceptOfTheWeek", () => {
    const brief = makeBrief();
    brief.translations.en.conceptOfTheWeek = "";
    expect(parseWeeklyBrief(JSON.stringify(brief))).toBeNull();
  });
});

describe.each(["deepDiveSummary", "questionTitle"] as const)("%s", (field) => {
  it("is optional and survives a parse and serialize round trip", () => {
    const brief = makeBrief();
    expect(parseWeeklyBrief(serializeWeeklyBrief(brief))).toEqual(brief);
    brief.translations["zh-TW"][field] = "精讀文字";
    expect(parseWeeklyBrief(serializeWeeklyBrief(brief))).toEqual(brief);
  });

  it("is rejected when present but empty", () => {
    const brief = makeBrief();
    brief.translations.en[field] = " ";
    expect(parseWeeklyBrief(JSON.stringify(brief))).toBeNull();
  });
});

describe("findMarkup", () => {
  it.each([
    ["見https://example.test", "連結或網址"],
    ["[論文](x)", "連結或網址"],
    ["<b>重點</b>", "HTML"],
    ["成本 $5", "公式或 $ 符號"],
    ["\\(x\\)", "公式或 $ 符號"],
    ["**重點**", "Markdown 語法"],
    ["第一行\n- 項目", "Markdown 語法"],
    ["# 標題", "Markdown 語法"],
    ["_重點_", "Markdown 語法"],
  ])("finds markup in %j", (text, expected) => {
    expect(findMarkup(text)).toBe(expected);
  });

  it.each(["本文比較 2 種方法，誤差低於 3.5%。", "A follow-up on snake_case_names, 2 * 3 and R&D.", ""])(
    "accepts plain text %j",
    (text) => {
      expect(findMarkup(text)).toBeNull();
    },
  );
});
