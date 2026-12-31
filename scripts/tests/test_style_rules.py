import pytest

from scripts.generation.concept import build_concept_prompt
from scripts.generation.prompt import build_prompts
from scripts.generation.style_rules import MATH_AND_CURRENCY_RULES
from scripts.generation.teacher import build_teacher_prompt
from scripts.tests.test_teacher import DEEP_DIVE

LANGUAGES = ("zh-TW", "en", "fr")


@pytest.mark.parametrize("language", LANGUAGES)
def test_brief_prompt_contains_the_rule_once(language) -> None:
    prompts, _ = build_prompts([], [], "2026-W32")
    assert prompts[language].count(MATH_AND_CURRENCY_RULES) == 1


@pytest.mark.parametrize("language", LANGUAGES)
def test_teacher_prompt_contains_the_rule_once(language) -> None:
    assert build_teacher_prompt(DEEP_DIVE, "Paper", language).count(MATH_AND_CURRENCY_RULES) == 1


@pytest.mark.parametrize("language", LANGUAGES)
def test_concept_prompt_contains_the_rule_once(language) -> None:
    assert build_concept_prompt([], [], language).count(MATH_AND_CURRENCY_RULES) == 1


def test_rule_covers_delimiters_underscores_currency_and_plain_text() -> None:
    assert "Inline math: $...$" in MATH_AND_CURRENCY_RULES
    assert "Display math: $$...$$" in MATH_AND_CURRENCY_RULES
    assert "Never escape underscores inside math" in MATH_AND_CURRENCY_RULES
    assert '"USD 5 million", never "$5 million"' in MATH_AND_CURRENCY_RULES
    assert "summary and deepDiveSummary contain no math" in MATH_AND_CURRENCY_RULES
    # The rule must reach the model with single and doubled backslashes intact.
    assert r"\\geq in the JSON becomes \geq" in MATH_AND_CURRENCY_RULES
