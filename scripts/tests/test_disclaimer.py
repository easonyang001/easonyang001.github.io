from __future__ import annotations

import json

import pytest

from scripts import generate_news
from scripts.generation.brief import LANGUAGES, assemble_brief, serialize_brief
from scripts.generation.critic import find_repeated_summaries
from scripts.generation.disclaimer import PREPRINT_DISCLAIMERS, add_preprint_disclaimer
from scripts.generation.tex import loads_model_json
from scripts.processing.publish_gate import NOT_PEER_REVIEWED, main

PAPER = {"arxiv_id": "2612.00001", "title": "Paper one", "url": "https://arxiv.org/abs/2612.00001", "score": 3}
W53_CONCEPT = r'{"x": "$$| \text{logical} \\rangle = \\frac{1}{\\sqrt{2}} (|00000\\rangle + |11111\\rangle)$$"}'


def _brief(deep_dive: str) -> dict:
    return assemble_brief({
        language: {
            "title": "Weekly brief",
            "summary": "One paper.",
            "deepDiveSummary": "Why it is worth reading.",
            "sections": {
                "weeklyNews": "News.",
                "selectedPapers": f"[Paper one]({PAPER['url']}) {PREPRINT_DISCLAIMERS[language]}",
                "literatureDeepDive": deep_dive,
            },
        }
        for language in LANGUAGES
    })


@pytest.mark.parametrize("language", LANGUAGES)
def test_sentence_satisfies_the_gate_and_is_added_once(language):
    once = add_preprint_disclaimer("## Overview\n\nA walkthrough.", language)
    assert NOT_PEER_REVIEWED[language].search(once)
    assert once.startswith(f"## Overview\n\n{PREPRINT_DISCLAIMERS[language]}")
    assert add_preprint_disclaimer(once, language) == once


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Body.", "{} Body."),
        ("# Title\n\n## Overview\nBody.\n\n## Next\nMore.", "# Title\n\n## Overview\n{} Body.\n\n## Next\nMore."),
        ("## Overview\n\n- item", "## Overview\n\n{}\n\n- item"),
        ("## Overview\n\n**Bold** start.", "## Overview\n\n{} **Bold** start."),
        ("## Overview", "## Overview\n\n{}"),
    ],
)
def test_sentence_opens_the_first_section(text, expected):
    assert add_preprint_disclaimer(text, "en") == expected.format(PREPRINT_DISCLAIMERS["en"])


def test_existing_disclaimer_in_other_words_is_kept():
    text = "## Overview\n\nThis preprint is not yet peer-reviewed."
    assert add_preprint_disclaimer(text, "en") == text


def test_copied_summary_is_still_detected():
    copied = "The authors train a small circuit on eight qubits and compare it with a classical baseline."
    translation = {
        "summary": "",
        "deepDiveSummary": copied,
        "sections": {"weeklyNews": "", "literatureDeepDive": add_preprint_disclaimer(f"## Overview\n\n{copied}", "en")},
    }
    assert len(find_repeated_summaries(translation)) == 1


def test_nothing_is_added_in_a_week_without_papers():
    brief = _brief("About an announcement.")
    generate_news._add_preprint_disclaimers(brief, [])
    assert brief == _brief("About an announcement.")


def test_w53_draft_is_held_only_by_the_critic(tmp_path, capsys):
    def gate(brief: dict) -> list[tuple[str, str]]:
        draft = {
            "week_label": "2026-W53",
            "title": "Weekly brief",
            "content_md": serialize_brief(brief),
            "sources": generate_news._build_sources([PAPER], []),
            "qa_report": {
                language: {"status": "needs_review", "unsupported_claims": []} for language in ("zh-TW", "en")
            },
        }
        path = tmp_path / "draft.json"
        path.write_text(json.dumps(draft), encoding="utf-8")
        assert main([str(path)]) == 2
        return [(reason["code"], reason["where"]) for reason in json.loads(capsys.readouterr().out)["reasons"]]

    critic = [("critic_not_passed", "qa_report.zh-TW"), ("critic_not_passed", "qa_report.en")]
    brief = _brief("## Overview\n\nA walkthrough.")
    brief["translations"]["en"]["conceptOfTheWeek"] = json.loads(W53_CONCEPT)["x"]
    assert gate(brief) == [
        *(("preprint_disclaimer_missing", f"{language}.sections.literatureDeepDive") for language in LANGUAGES),
        ("math_control_character", "en.conceptOfTheWeek"),
        *critic,
    ]

    brief["translations"]["en"]["conceptOfTheWeek"] = loads_model_json(W53_CONCEPT)["x"]
    generate_news._add_preprint_disclaimers(brief, [PAPER])
    assert gate(brief) == critic
