from __future__ import annotations

import json

import pytest

from scripts.generation.brief import parse_generated_translation
from scripts.generation.concept import parse_concept
from scripts.generation.teacher import parse_deep_dive
from scripts.generation.tex import _AMBIGUOUS_COMMANDS, loads_model_json, repair_tex_backslashes
from scripts.generation.translator import parse_brief_translation, parse_markdown_translation
from scripts.processing.publish_gate import _find_control_characters

DELIMITERS = [("$", "$"), ("$$", "$$"), (r"\(", r"\)"), (r"\[", r"\]")]
FORMULAS = [
    r"\text{min}",
    r"\frac{1}{2}",
    r"|0\rangle",
    r"\nu",
    r"\beta",
    r"\theta + \bar{x}",
    r"\left( a \right)",
    r"E_{\text{min, \textbf{a_{\nu}}}} \neq \frac{\beta}{\sqrt{\rho}}",
    r"\{a, b\} \, \| \_",
    r"\underline{x} \uparrow \upsilon",
]
# What the model returned for en.conceptOfTheWeek in 2026-W53.
W53 = r"$$| \text{logical} \\rangle = \\frac{1}{\\sqrt{2}} (|00000\\rangle + |11111\\rangle)$$"
W53_TEX = r"$$| \text{logical} \rangle = \frac{1}{\sqrt{2}} (|00000\rangle + |11111\rangle)$$"


def _raw(body: str) -> str:
    return f'{{"x": "{body}"}}'


@pytest.mark.parametrize(("opening", "closing"), DELIMITERS)
@pytest.mark.parametrize("formula", FORMULAS)
def test_unescaped_formula_is_restored(opening, closing, formula):
    text = f"Good, {opening}{formula}{closing} here."
    assert loads_model_json(_raw(text)) == {"x": text}


@pytest.mark.parametrize("command", sorted(_AMBIGUOUS_COMMANDS))
def test_every_listed_command_is_restored(command):
    text = rf"$a \{command} b$"
    assert loads_model_json(_raw(text)) == {"x": text}


@pytest.mark.parametrize(("opening", "closing"), DELIMITERS)
@pytest.mark.parametrize("formula", FORMULAS)
def test_correct_json_is_unchanged(opening, closing, formula):
    raw = json.dumps({"x": f'"Good"\n\n{opening}{formula}{closing}\n- C:\\temp\tend', "y": [1, "\\"]})
    assert repair_tex_backslashes(raw) == raw


def test_repair_is_idempotent():
    once = repair_tex_backslashes(_raw(W53))
    assert once != _raw(W53)
    assert repair_tex_backslashes(once) == once


@pytest.mark.parametrize(
    "body",
    [
        r"one\ttwo\nu and \beta",
        r"Cell\text, then $x$ and\theta",
        r"`$\theta$`",
        r"```\n$\theta$\n```",
        r"costs $5 million\nu and \"$3\" billion",
        r"$$\na = b \\\\\nu = c\n$$",
        r"$$\nu = 1\n$$",
        r"$$a =\ne^{x}$$",
        r"$$\n\tE = 1\n$$",
        r"say \"$x$\" \u4e2d$y$",
    ],
)
def test_text_code_and_line_breaks_are_unchanged(body):
    assert repair_tex_backslashes(_raw(body)) == _raw(body)


def test_formula_after_a_line_break_or_unicode_escape():
    assert loads_model_json(_raw(r"a\n$\theta$ \u4e2d$\nu$")) == {"x": "a\n$\\theta$ 中$\\nu$"}


def test_invalid_json_still_raises():
    with pytest.raises(json.JSONDecodeError):
        loads_model_json(r'{"x": "$\theta$')


def test_every_parser_repairs_the_w53_formula():
    brief = (
        r'{"title": "T", "summary": "S", "deepDiveSummary": "D", "questionTitle": "Q?", "sections":'
        rf' {{"weeklyNews": "{W53}", "selectedPapers": "P", "literatureDeepDive": "L"}}}}'
    )
    texts = [
        parse_concept(f'{{"conceptOfTheWeek": "{W53}"}}'),
        parse_deep_dive(f'{{"literatureDeepDive": "{W53}"}}'),
        parse_markdown_translation(f'{{"translation": "{W53}"}}', "fr"),
        parse_generated_translation("en", brief)["sections"]["weeklyNews"],
        parse_brief_translation(brief, "fr")["sections"]["weeklyNews"],
    ]
    assert _find_control_characters(json.loads(_raw(W53))["x"])
    for text in texts:
        assert text == W53_TEX
        assert _find_control_characters(text) == []
