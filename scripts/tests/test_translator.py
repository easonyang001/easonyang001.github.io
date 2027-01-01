from __future__ import annotations

import json

import pytest

from scripts.generation import translator
from scripts.generation.style_rules import MATH_AND_CURRENCY_RULES

CANONICAL_BRIEF = {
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


def _brief_json(*, empty_section: bool = False) -> str:
    brief = json.loads(json.dumps(CANONICAL_BRIEF))
    if empty_section:
        brief["sections"]["selectedPapers"] = ""
    return json.dumps(brief)


def _markdown_json(*, empty: bool = False) -> str:
    return json.dumps({"translation": "" if empty else "## Titre\nContenu traduit."})


def test_build_brief_translation_prompt_includes_source_and_rules() -> None:
    prompt = translator.build_brief_translation_prompt(CANONICAL_BRIEF, "fr")
    assert "Deep read" in prompt
    assert "French" in prompt
    assert "Never add a claim" in prompt


def test_build_brief_translation_prompt_requires_plain_text_summaries() -> None:
    prompt = translator.build_brief_translation_prompt(CANONICAL_BRIEF, "fr")
    assert "summary, deepDiveSummary and questionTitle must stay plain text" in prompt
    assert 'never turn "USD" back into "$"' in prompt
    assert "deepDiveSummary must not exceed 300 characters" in prompt
    assert '"deepDiveSummary": "..."' in prompt


def test_parse_brief_translation_rejects_a_missing_deep_dive_summary() -> None:
    brief = {key: value for key, value in CANONICAL_BRIEF.items() if key != "deepDiveSummary"}
    with pytest.raises(ValueError, match=r"fr\.deepDiveSummary must be a non-empty string"):
        translator.parse_brief_translation(json.dumps(brief), "fr")


@pytest.mark.parametrize(("language", "limit"), [("zh-TW", 36), ("fr", 60)])
def test_build_brief_translation_prompt_limits_the_question_title(language: str, limit: int) -> None:
    prompt = translator.build_brief_translation_prompt(CANONICAL_BRIEF, language)
    assert f"ends with a question mark, at most {limit} characters" in prompt
    assert "add no claim, result or number" in prompt
    assert '"questionTitle": "..."' in prompt


def test_translate_brief_translation_drops_a_bad_question_title_after_retrying(monkeypatch, capsys) -> None:
    calls = []
    bad = json.dumps({**CANONICAL_BRIEF, "questionTitle": "Not a question"})
    monkeypatch.setattr(translator, "generate_draft", lambda *args, **kwargs: calls.append(1) or bad)

    result = translator.translate_brief_translation(CANONICAL_BRIEF, "fr")

    assert len(calls) == translator.MAX_TRANSLATE_ATTEMPTS
    assert "questionTitle" not in result
    assert result["summary"] == "Summary"
    assert "問句標題不合格" in capsys.readouterr().out


def test_translate_brief_translation_ignores_a_question_title_the_source_lacks(monkeypatch) -> None:
    monkeypatch.setattr(translator, "generate_draft", lambda *args, **kwargs: _brief_json())
    canonical = {key: value for key, value in CANONICAL_BRIEF.items() if key != "questionTitle"}
    assert "questionTitle" not in translator.translate_brief_translation(canonical, "fr")


def test_build_markdown_translation_prompt_includes_source_and_rules() -> None:
    prompt = translator.build_markdown_translation_prompt("## Heading\nBody text.", "zh-TW")
    assert "Body text." in prompt
    assert "Traditional Chinese" in prompt
    assert "Never shift evidence-strength framing" in prompt


@pytest.mark.parametrize("language", ["zh-TW", "fr"])
def test_translation_prompts_include_math_and_currency_rules(language: str) -> None:
    for prompt in (
        translator.build_brief_translation_prompt(CANONICAL_BRIEF, language),
        translator.build_markdown_translation_prompt(r"Depth $x_i \geq 2$.", language),
    ):
        assert MATH_AND_CURRENCY_RULES in prompt
        assert "Copy every formula" in prompt
    assert r"Depth $x_i \geq 2$." in prompt


def test_parse_brief_translation_accepts_valid_response() -> None:
    parsed = translator.parse_brief_translation(_brief_json(), "fr")
    assert parsed["sections"]["literatureDeepDive"] == "Deep read"


def test_parse_brief_translation_accepts_code_fence() -> None:
    parsed = translator.parse_brief_translation(f"```json\n{_brief_json()}\n```", "en")
    assert parsed["title"] == "Title"


def test_parse_brief_translation_rejects_incomplete_translation() -> None:
    with pytest.raises(ValueError, match="selectedPapers must be non-empty"):
        translator.parse_brief_translation(_brief_json(empty_section=True), "fr")


def test_parse_brief_translation_rejects_invalid_json() -> None:
    with pytest.raises(ValueError, match="invalid fr translation JSON"):
        translator.parse_brief_translation("not json", "fr")


def test_parse_markdown_translation_accepts_valid_response() -> None:
    content = translator.parse_markdown_translation(_markdown_json(), "fr")
    assert "Contenu traduit." in content


def test_parse_markdown_translation_accepts_code_fence() -> None:
    content = translator.parse_markdown_translation(f"```json\n{_markdown_json()}\n```", "fr")
    assert "Contenu traduit." in content


def test_parse_markdown_translation_rejects_empty_content() -> None:
    with pytest.raises(ValueError, match="must be non-empty"):
        translator.parse_markdown_translation(_markdown_json(empty=True), "fr")


def test_parse_markdown_translation_rejects_wrong_shape() -> None:
    with pytest.raises(ValueError, match="translation"):
        translator.parse_markdown_translation(json.dumps({"wrong_key": "text"}), "fr")


def test_translate_brief_translation_retries_after_a_bad_response(monkeypatch, capsys) -> None:
    responses = iter([_brief_json(empty_section=True), _brief_json()])
    monkeypatch.setattr(translator, "generate_draft", lambda *args, **kwargs: next(responses))

    result = translator.translate_brief_translation(CANONICAL_BRIEF, "fr")

    assert result["sections"]["selectedPapers"] == "Papers"
    assert "未通過驗證" in capsys.readouterr().out


def test_translate_brief_translation_gives_up_after_max_attempts(monkeypatch) -> None:
    monkeypatch.setattr(translator, "generate_draft", lambda *args, **kwargs: _brief_json(empty_section=True))

    with pytest.raises(ValueError, match="selectedPapers must be non-empty"):
        translator.translate_brief_translation(CANONICAL_BRIEF, "fr")


def test_translate_markdown_retries_after_a_bad_response(monkeypatch, capsys) -> None:
    responses = iter([_markdown_json(empty=True), _markdown_json()])
    monkeypatch.setattr(translator, "generate_draft", lambda *args, **kwargs: next(responses))

    content = translator.translate_markdown("## Heading\nBody.", "fr")

    assert "Contenu traduit." in content
    assert "未通過驗證" in capsys.readouterr().out


def test_translate_markdown_gives_up_after_max_attempts(monkeypatch) -> None:
    monkeypatch.setattr(translator, "generate_draft", lambda *args, **kwargs: _markdown_json(empty=True))

    with pytest.raises(ValueError, match="must be non-empty"):
        translator.translate_markdown("## Heading\nBody.", "fr")
