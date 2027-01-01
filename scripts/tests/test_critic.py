from __future__ import annotations

import json

import pytest

from scripts.generation import critic
from scripts.processing.publish_gate import _check_critic

TRANSLATION = {
    "title": "Weekly Brief",
    "sections": {
        "weeklyNews": "Some news happened.",
        "selectedPapers": "A paper about QAOA.",
        "literatureDeepDive": "A deep dive into the QAOA paper.",
    },
}
PAPERS = [
    {
        "arxiv_id": "2608.00001",
        "title": "Paper title",
        "authors": ["A. Author"],
        "url": "https://arxiv.org/abs/2608.00001",
        "abstract": "Paper abstract",
    }
]
NEWS = [{"source": "Publisher", "title": "News title", "url": "https://example.com/news", "snippet": "Summary"}]


def _report_json(*, status: str = "pass", score: float = 0.9, bad_status: bool = False, bad_score: bool = False) -> str:
    report = {
        "status": "not-a-status" if bad_status else status,
        "score": 5.0 if bad_score else score,
        "unsupported_claims": [],
        "numerical_mismatches": [],
        "missing_caveats": [],
        "overclaiming": [],
        "other_issues": [],
        "summary": "Looks fine.",
    }
    return json.dumps(report)


def test_build_critic_prompt_includes_content_and_grounding() -> None:
    prompt = critic.build_critic_prompt(TRANSLATION, PAPERS, NEWS, None, "en")
    assert "A deep dive into the QAOA paper." in prompt
    assert "Paper title" in prompt
    assert "News title" in prompt
    assert "English" in prompt


def test_build_critic_prompt_includes_concept_when_present() -> None:
    translation = {**TRANSLATION, "conceptOfTheWeek": "## In One Sentence\nQAOA explained."}
    prompt = critic.build_critic_prompt(translation, PAPERS, NEWS, None, "en")
    assert "conceptOfTheWeek" in prompt
    assert "QAOA explained." in prompt


def test_build_critic_prompt_omits_concept_block_when_absent() -> None:
    prompt = critic.build_critic_prompt(TRANSLATION, PAPERS, NEWS, None, "en")
    assert "=== conceptOfTheWeek ===" not in prompt


def test_parse_qa_report_accepts_valid_response() -> None:
    report = critic.parse_qa_report(_report_json())
    assert report["status"] == "pass"
    assert report["score"] == 0.9


def test_parse_qa_report_accepts_code_fence() -> None:
    report = critic.parse_qa_report(f"```json\n{_report_json()}\n```")
    assert report["status"] == "pass"


def test_parse_qa_report_rejects_invalid_status() -> None:
    with pytest.raises(ValueError, match="status must be one of"):
        critic.parse_qa_report(_report_json(bad_status=True))


def test_parse_qa_report_rejects_out_of_range_score() -> None:
    with pytest.raises(ValueError, match="score must be a number between 0 and 1"):
        critic.parse_qa_report(_report_json(bad_score=True))


def test_parse_qa_report_rejects_wrong_shape() -> None:
    with pytest.raises(ValueError, match="QA report must be a JSON object"):
        critic.parse_qa_report(json.dumps(["not", "an", "object"]))


def test_parse_qa_report_rejects_invalid_json() -> None:
    with pytest.raises(ValueError, match="invalid QA report JSON"):
        critic.parse_qa_report("not json")


def test_review_translation_retries_after_a_bad_response(monkeypatch, capsys) -> None:
    responses = iter([_report_json(bad_status=True), _report_json(status="needs_review", score=0.4)])
    monkeypatch.setattr(critic, "generate_draft", lambda *args, **kwargs: next(responses))

    report = critic.review_translation(TRANSLATION, PAPERS, NEWS, None, "en")

    assert report["status"] == "needs_review"
    assert "未通過驗證" in capsys.readouterr().out


def test_review_translation_gives_up_after_max_attempts(monkeypatch) -> None:
    monkeypatch.setattr(critic, "generate_draft", lambda *args, **kwargs: _report_json(bad_status=True))

    with pytest.raises(ValueError, match="status must be one of"):
        critic.review_translation(TRANSLATION, PAPERS, NEWS, None, "en")


OPENING = (
    "The authors test whether a parity mapping widens the minimum spectral gap of frustrated Ising rings, "
    "using finite-size calculations. This preprint has not been peer reviewed."
)
OPENING_ZH = "作者使用有限大小計算，分析奇偶映射是否能增加挫折伊辛環的最小光譜間隙。本文為預印本，未經同行審查。"


def _translation(summary: str, deep_dive_summary: str, opening: str = OPENING) -> dict:
    body = f"### Parity mapping\n\n**What Happened:**\n\n{opening}\n\nA later paragraph about limitations and scope."
    return {
        "title": "Weekly Brief",
        "summary": summary,
        "deepDiveSummary": deep_dive_summary,
        "sections": {"weeklyNews": body, "selectedPapers": "A paper.", "literatureDeepDive": body},
    }


ORIGINAL = "This issue covers new work on annealing hardware and one funding announcement."


def test_build_critic_prompt_asks_for_source_support_of_both_summaries() -> None:
    prompt = critic.build_critic_prompt(_translation("Issue summary.", "Dive intro."), PAPERS, NEWS, None, "en")
    assert "=== summary ===\nIssue summary." in prompt
    assert "=== deepDiveSummary ===\nDive intro." in prompt
    assert 'Go through "summary" and "deepDiveSummary" one factual claim at a time' in prompt


def test_build_critic_prompt_reviews_the_question_title() -> None:
    translation = _translation("Issue summary.", "Dive intro.")
    assert "=== questionTitle ===\n(none)" in critic.build_critic_prompt(translation, PAPERS, NEWS, None, "en")
    translation["questionTitle"] = "A wider gap?"
    prompt = critic.build_critic_prompt(translation, PAPERS, NEWS, None, "en")
    assert "=== questionTitle ===\nA wider gap?" in prompt
    assert '"questionTitle" (if present) is a headline' in prompt


@pytest.mark.parametrize(
    ("text", "opening"),
    [
        (OPENING, OPENING),
        (OPENING.split(". ")[0], OPENING),  # only the first sentence
        (f"{OPENING} {ORIGINAL} {ORIGINAL}", OPENING),  # copy plus extra text
        (OPENING.upper().replace("widens", "increases"), OPENING),
        (OPENING, OPENING.replace("parity mapping", "[parity mapping](https://arxiv.org/abs/2608.00001)")),
        (OPENING_ZH, OPENING_ZH),
        (OPENING_ZH.replace("增加", "擴大").replace("，", ","), OPENING_ZH),
    ],
)
def test_find_repeated_summaries_flags_copies_of_the_opening(text, opening) -> None:
    reasons = critic.find_repeated_summaries(_translation(text, text, opening))
    assert [reason.split(":")[0] for reason in reasons] == ["summary", "deepDiveSummary"]


@pytest.mark.parametrize(
    ("text", "opening"),
    [
        (ORIGINAL, OPENING),
        ("Can a parity mapping make frustrated Ising rings easier to anneal? The paper gives a small-scale answer.", OPENING),
        ("這篇論文探討奇偶映射對量子退火的影響，值得關心最佳化方法的讀者一讀。", OPENING_ZH),
        (ORIGINAL, ""),
    ],
)
def test_find_repeated_summaries_accepts_original_text(text, opening) -> None:
    assert critic.find_repeated_summaries(_translation(text, text, opening)) == []


def test_review_translation_fails_a_repeated_summary_the_model_passed(monkeypatch) -> None:
    monkeypatch.setattr(critic, "generate_draft", lambda *args, **kwargs: _report_json())

    report = critic.review_translation(_translation(ORIGINAL, OPENING), PAPERS, NEWS, None, "en")

    assert report["status"] == "needs_review"
    assert report["other_issues"] == [
        "deepDiveSummary: repeats the first paragraph of literatureDeepDive (100% overlap)"
    ]
    assert [reason["code"] for reason in _check_critic({"zh-TW": report, "en": report})] == ["critic_not_passed"] * 2


def test_review_translation_keeps_a_clean_pass(monkeypatch) -> None:
    monkeypatch.setattr(critic, "generate_draft", lambda *args, **kwargs: _report_json())
    report = critic.review_translation(_translation(ORIGINAL, ORIGINAL), PAPERS, NEWS, None, "en")
    assert report == json.loads(_report_json())


def test_unsupported_summary_claim_reaches_the_publish_gate(monkeypatch) -> None:
    response = {**json.loads(_report_json()), "unsupported_claims": ["summary: claims a 40% speedup"]}
    monkeypatch.setattr(critic, "generate_draft", lambda *args, **kwargs: json.dumps(response))

    report = critic.review_translation(_translation(ORIGINAL, ORIGINAL), PAPERS, NEWS, None, "en")

    assert report["unsupported_claims"] == ["summary: claims a 40% speedup"]
    assert [reason["code"] for reason in _check_critic({"zh-TW": report, "en": report})] == ["critic_not_passed"] * 2
