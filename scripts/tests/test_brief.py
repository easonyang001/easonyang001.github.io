from __future__ import annotations

import json

import pytest

from scripts.generation.brief import (
    BRIEF_FORMAT,
    assemble_brief,
    parse_generated_translation,
    validate_plain_text,
    validate_translation,
)


def _translation() -> dict:
    return {
        "title": "Title",
        "summary": "Summary",
        "deepDiveSummary": "Deep dive summary",
        "questionTitle": "A shorter circuit?",
        "sections": {
            "weeklyNews": "News",
            "selectedPapers": "Papers",
            "literatureDeepDive": "Deep read",
        },
    }


def test_parses_a_complete_translation() -> None:
    parsed = parse_generated_translation("fr", json.dumps(_translation()))
    assert parsed["sections"]["literatureDeepDive"] == "Deep read"


def test_accepts_json_code_fence() -> None:
    parsed = parse_generated_translation("en", f"```json\n{json.dumps(_translation())}\n```")
    assert parsed["title"] == "Title"


def test_rejects_an_empty_section() -> None:
    translation = _translation()
    translation["sections"]["selectedPapers"] = ""
    with pytest.raises(ValueError, match="selectedPapers must be non-empty"):
        parse_generated_translation("en", json.dumps(translation))


def test_rejects_an_overlong_summary() -> None:
    translation = _translation()
    translation["summary"] = "x" * 501
    with pytest.raises(ValueError, match="must not exceed 500 characters"):
        parse_generated_translation("fr", json.dumps(translation))


@pytest.mark.parametrize("value", [None, "", "   "])
def test_rejects_a_missing_deep_dive_summary(value: str | None) -> None:
    translation = _translation()
    translation["deepDiveSummary"] = value
    with pytest.raises(ValueError, match=r"fr\.deepDiveSummary must be a non-empty string"):
        parse_generated_translation("fr", json.dumps(translation))


def test_limits_the_deep_dive_summary_to_300_characters() -> None:
    translation = _translation()
    translation["deepDiveSummary"] = "x" * 300
    parse_generated_translation("fr", json.dumps(translation))
    translation["deepDiveSummary"] = "x" * 301
    with pytest.raises(ValueError, match=r"deepDiveSummary must not exceed 300 characters"):
        parse_generated_translation("fr", json.dumps(translation))


@pytest.mark.parametrize(("language", "limit"), [("zh-TW", 36), ("en", 60), ("fr", 60)])
def test_limits_the_question_title_per_language(language: str, limit: int) -> None:
    mark = "\uff1f" if language == "zh-TW" else "?"
    validate_translation(language, {**_translation(), "questionTitle": "x" * (limit - 1) + mark})
    with pytest.raises(ValueError, match=rf"{language}\.questionTitle must not exceed {limit} characters"):
        validate_translation(language, {**_translation(), "questionTitle": "x" * limit + mark})


@pytest.mark.parametrize("value", [None, "", " ", 1, "A statement.", "A question? An answer.", "One?\nTwo?", "Is $x$ 2?"])
def test_rejects_a_bad_question_title_until_the_last_attempt(value: object) -> None:
    raw = json.dumps({**_translation(), "questionTitle": value})
    with pytest.raises(ValueError, match=r"en\.questionTitle must"):
        parse_generated_translation("en", raw)
    parsed = parse_generated_translation("en", raw, last_attempt=True)
    assert "questionTitle" not in parsed
    assert parsed["summary"] == "Summary"


def test_question_title_is_optional_in_older_drafts_but_always_requested() -> None:
    translation = _translation()
    del translation["questionTitle"]
    validate_translation("en", translation)
    with pytest.raises(ValueError, match="questionTitle"):
        parse_generated_translation("en", json.dumps(translation))


@pytest.mark.parametrize(
    "summary",
    [
        "This week:\n- First result\n- Second result",
        "* First result",
        "1. First result\n2. Second result",
        "## Highlights\nA new result.",
        "> A quoted result.",
        "A **major** result.",
        "A *notable* result.",
        "A _notable_ result.",
        "本週__重點__整理。",
        "The `QAOA` result.",
        "See [the paper](https://arxiv.org/abs/2608.00001).",
        "See https://example.com for details.",
        "See arxiv.org/abs/2608.00001 for details.",
        "A <strong>major</strong> result.",
        "Research&nbsp;news.",
        r"Depth $p \geq 2$ is needed.",
        r"Depth \(p\) is needed.",
        "The company raised $5 million.",
    ],
)
@pytest.mark.parametrize("field", ["summary", "deepDiveSummary"])
def test_rejects_markup_in_plain_text_fields(field: str, summary: str) -> None:
    translation = _translation()
    translation[field] = summary
    with pytest.raises(ValueError, match=rf"en\.{field} must be plain text"):
        parse_generated_translation("en", json.dumps(translation))


@pytest.mark.parametrize(
    "summary",
    [
        "A 3-qubit test - run on hardware - beat A* search by 0.8% (p < 0.05). It raised USD 5 million.",
        "本週重點：量子退火與 QAOA 的比較，誤差低於 1%；所有 arXiv 論文皆為未經同儕審查的預印本。",
        "Cette semaine : l'algorithme quantique d'IBM & ses limites. Le paramètre max_iter vaut 100.",
    ],
)
def test_accepts_plain_text_summary(summary: str) -> None:
    translation = _translation()
    translation["summary"] = summary
    assert parse_generated_translation("en", json.dumps(translation))["summary"] == summary


@pytest.mark.parametrize("prefix", ["見", "見：", "（", "，", "。", "「", "é", "x", "_", "1"])
@pytest.mark.parametrize("scheme", ["https", "http", "HTTPS"])
def test_rejects_url_after_any_character(prefix: str, scheme: str) -> None:
    with pytest.raises(ValueError, match="contains a link or URL"):
        validate_plain_text("zh-TW.summary", f"詳{prefix}{scheme}://example.com")


@pytest.mark.parametrize("text", ["見www.example.com", "見example.com/a", "見10.1234/abc"])
def test_rejects_other_links_glued_to_chinese(text: str) -> None:
    with pytest.raises(ValueError, match="contains a link or URL"):
        validate_plain_text("zh-TW.summary", text)


def test_sections_may_still_contain_markdown() -> None:
    translation = _translation()
    translation["sections"]["weeklyNews"] = "- **News** [link](https://example.com) $x$"
    parse_generated_translation("en", json.dumps(translation))


def test_rejects_invalid_json() -> None:
    with pytest.raises(ValueError, match="invalid en translation JSON"):
        parse_generated_translation("en", "not json")


def test_assemble_brief_combines_translations_by_language() -> None:
    translations = {language: _translation() for language in ("zh-TW", "en", "fr")}
    brief = assemble_brief(translations)
    assert brief["format"] == BRIEF_FORMAT
    assert brief["contentType"] == "markdown"
    assert brief["translations"]["fr"]["sections"]["literatureDeepDive"] == "Deep read"
