from __future__ import annotations

import json

import pytest

from scripts import generate_news
from scripts.generation import critic, summary_rewriter
from scripts.processing.publish_gate import _check_critic

OPENING = (
    "The authors test whether a parity mapping widens the minimum spectral gap of frustrated Ising rings, "
    "using finite-size calculations. This preprint has not been peer reviewed."
)
ORIGINAL = "This issue covers new work on annealing hardware and one funding announcement."
FIXED = "Can a different encoding make hard annealing problems easier? A small-scale study looks for an answer."
CLAIM = "summary: claims a 40% speedup"


def _brief(summary: str = ORIGINAL, deep_dive_summary: str = ORIGINAL) -> dict:
    sections = {key: f"## Heading\n\n{OPENING}" for key in ("weeklyNews", "selectedPapers", "literatureDeepDive")}
    translation = {"title": "Brief", "summary": summary, "deepDiveSummary": deep_dive_summary, "sections": sections}
    return {"translations": {"en": translation}}


def _report(*claims: str, status: str = "pass") -> str:
    lists = {field: [] for field in critic.LIST_FIELDS}
    return json.dumps({"status": status, "score": 0.9, **lists, "unsupported_claims": list(claims), "summary": "Ok."})


def _mock_model(monkeypatch, *, rewrites=(), reviews=()) -> dict[str, list[str]]:
    """Queue model responses; running past the end of a queue fails the test."""
    prompts: dict[str, list[str]] = {"rewrite": [], "review": []}

    def fake(kind, responses):
        queue = list(responses)

        def generate(prompt, **kwargs):
            prompts[kind].append(prompt)
            response = queue.pop(0)
            if isinstance(response, Exception):
                raise response
            return response

        return generate

    texts = [item if isinstance(item, Exception) else json.dumps({"text": item}) for item in rewrites]
    monkeypatch.setattr(summary_rewriter, "generate_draft", fake("rewrite", texts))
    monkeypatch.setattr(critic, "generate_draft", fake("review", reviews))
    return prompts


def _run(brief: dict) -> dict:
    generate_news._rewrite_repeated_summaries(brief, [], [], None)
    return generate_news._build_qa_report(brief, [], [], None)["en"]


def _is_held(report: dict) -> bool:
    return bool(_check_critic({"zh-TW": report, "en": report}))


def test_acceptable_summaries_are_not_rewritten(monkeypatch) -> None:
    prompts = _mock_model(monkeypatch, reviews=[_report()])
    brief = _brief()
    assert not _is_held(_run(brief))
    assert brief == _brief()
    assert prompts["rewrite"] == []


@pytest.mark.parametrize("first", [OPENING, "- a list item", RuntimeError("timeout")])
def test_repeated_summary_is_fixed_on_the_second_rewrite(monkeypatch, first) -> None:
    prompts = _mock_model(monkeypatch, rewrites=[first, FIXED], reviews=[_report()])
    brief = _brief(deep_dive_summary=OPENING)

    report = _run(brief)

    assert report["status"] == "pass"
    assert not _is_held(report)
    assert brief == _brief(deep_dive_summary=FIXED)  # nothing else changed
    assert "at most 300 characters" in prompts["rewrite"][0]
    assert f"(do not repeat) ===\n{OPENING}" in prompts["rewrite"][0]


def test_persistently_repeated_summary_needs_review(monkeypatch) -> None:
    prompts = _mock_model(monkeypatch, rewrites=[OPENING, OPENING], reviews=[_report()])
    brief = _brief(summary=OPENING)

    report = _run(brief)

    assert report["status"] == "needs_review"
    assert _is_held(report)
    assert len(prompts["rewrite"]) == 2
    assert brief == _brief(summary=OPENING)


def test_unsupported_claim_is_removed_and_reviewed_again(monkeypatch) -> None:
    prompts = _mock_model(monkeypatch, rewrites=[FIXED], reviews=[_report(CLAIM, status="needs_review"), _report()])
    brief = _brief()

    report = _run(brief)

    assert report["status"] == "pass"
    assert not _is_held(report)
    assert brief == _brief(summary=FIXED)
    assert "REMOVE THESE" in prompts["rewrite"][0]
    assert "- claims a 40% speedup" in prompts["rewrite"][0]
    assert f"=== summary ===\n{FIXED}" in prompts["review"][1]


def test_persistent_unsupported_claim_needs_review(monkeypatch) -> None:
    prompts = _mock_model(monkeypatch, rewrites=[FIXED], reviews=[_report(CLAIM), _report(CLAIM)])
    report = _run(_brief())
    assert report["status"] == "needs_review"
    assert _is_held(report)
    assert len(prompts["rewrite"]) == 1


@pytest.mark.parametrize(
    ("rewrite", "second_review"),
    [(RuntimeError("timeout"), []), ("See https://example.com", []), (FIXED, [RuntimeError("timeout")])],
)
def test_failed_rewrite_or_second_review_keeps_the_reviewed_text(monkeypatch, rewrite, second_review) -> None:
    _mock_model(monkeypatch, rewrites=[rewrite], reviews=[_report(CLAIM), *second_review])
    brief = _brief()

    report = _run(brief)

    assert brief == _brief()
    assert report["status"] == "needs_review"
    assert report["unsupported_claims"] == [CLAIM]


def test_unsupported_summary_claims_only_matches_entries_naming_a_field() -> None:
    report = {
        "unsupported_claims": [
            "summary: one",
            '"deepDiveSummary": two',
            "**Summary**: three",
            "weeklyNews: four",
            "Summary statistics in selectedPapers: five",
            None,
        ]
    }
    assert summary_rewriter.unsupported_summary_claims(report) == {
        "summary": ["one", "three"],
        "deepDiveSummary": ["two"],
    }
