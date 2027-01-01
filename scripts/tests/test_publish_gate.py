from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

from scripts.generation.brief import LANGUAGES, assemble_brief, serialize_brief
from scripts.processing.publish_gate import evaluate_draft, main, parse_published_weeks

PAPER_1 = "https://arxiv.org/abs/2608.00001"
PAPER_2 = "https://arxiv.org/abs/2608.00002"
NEWS_URL = "https://news.google.com/rss/articles/abc?oc=5&hl=en"
DISCLAIMERS = {
    "zh-TW": "（這是一篇預印本，尚未經過同行評審。）",
    "en": "(This is a preprint that has not been peer reviewed.)",
    "fr": "(Ceci est une prépublication qui n'a pas été évaluée par des pairs.)",
}
WEEKS = {"2026-W32"}


def _papers(language: str, first: bool = True, second: bool = True) -> str:
    note = DISCLAIMERS[language]
    return (
        f"- **Paper one**: result. [Read more]({PAPER_1}) {note if first else ''}\n"
        f"- **Paper two**: result. [Read more]({PAPER_2}) {note if second else ''}\n"
    )


def _translation(language: str) -> dict:
    return {
        "title": "Weekly brief",
        "summary": "Two papers and one announcement.",
        "deepDiveSummary": "Why the first paper is worth reading.",
        "sections": {
            "weeklyNews": f"**What Happened**: funding of $5 million. [Source]({NEWS_URL})",
            "selectedPapers": _papers(language),
            "literatureDeepDive": rf"{DISCLAIMERS[language]} Depth $p \geq 2$ and $$E = \langle H \rangle$$ in words.",
        },
        "conceptOfTheWeek": "## In One Sentence\nA concept.",
    }


def _critic(status: str = "pass", **overrides) -> dict:
    return {"status": status, "score": 0.9, "unsupported_claims": [], "summary": "Fine.", **overrides}


@pytest.fixture
def translations() -> dict:
    return {language: _translation(language) for language in LANGUAGES}


def _draft(translations: dict, **overrides) -> dict:
    return {
        "week_label": "2026-W33",
        "title": "Weekly brief",
        "content_md": serialize_brief(assemble_brief(translations)),
        "sources": [
            {"type": "arxiv", "id": "2608.00001", "title": "Paper one", "url": PAPER_1, "relevanceScore": 3},
            {"type": "arxiv", "id": "2608.00002", "title": "Paper two", "url": PAPER_2, "relevanceScore": 2},
            {"type": "news", "id": NEWS_URL, "title": "News", "url": NEWS_URL, "relevanceScore": 1},
        ],
        "qa_report": {language: _critic() for language in LANGUAGES},
        **overrides,
    }


def _codes(draft: dict, weeks=WEEKS) -> list[str]:
    report = evaluate_draft(draft, weeks)
    assert report["result"] == ("hold" if report["reasons"] else "pass")
    return sorted({reason["code"] for reason in report["reasons"]})


def _codes_with_text(translations: dict, text: str) -> list[str]:
    translations["en"]["sections"]["weeklyNews"] = text
    return _codes(_draft(translations))


def test_clean_draft_passes(translations):
    assert evaluate_draft(_draft(translations), WEEKS) == {
        "result": "pass",
        "weekLabel": "2026-W33",
        "reasons": [],
        "skipped": [],
    }


@pytest.mark.parametrize(
    "text",
    [
        f"<{PAPER_1}>",
        f"See {PAPER_1}.",
        f"**{PAPER_1}/**",
        f"([source]({NEWS_URL.replace('&', '&amp;')}))",
        '[a](http://ARXIV.org/abs/2608.00001 "title")',
        f'<a href="{PAPER_1}">a</a>',
    ],
)
def test_source_links_pass_in_any_notation(translations, text):
    assert _codes_with_text(translations, f"{text} {DISCLAIMERS['en']}") == []


@pytest.mark.parametrize(
    "text",
    [
        "[a](https://evil.example/x)",
        "見https://evil.example/x",
        "https&#58;//evil.example/x",
        "[a](https://arxiv.org@evil.example/x)",
        f"[a]({PAPER_1}9)",
        "[a](/research)",
        "[a]()",
        "[a][1]\n\n[1]: https://evil.example/x",
        "<a href=//evil.example>a</a>",
        "www.evil.example",
        "press@evil.example",
        f"[{PAPER_1}](https://evil.example/x) {DISCLAIMERS['en']}",
    ],
)
def test_holds_links_outside_sources(translations, text):
    assert _codes_with_text(translations, text) == ["link_not_in_sources"]


def test_links_are_checked_in_every_field_and_language(translations):
    translations["fr"]["conceptOfTheWeek"] = "[a](https://evil.example)"
    reasons = evaluate_draft(_draft(translations), WEEKS)["reasons"]
    assert [(r["code"], r["where"]) for r in reasons] == [("link_not_in_sources", "fr.conceptOfTheWeek")]


@pytest.mark.parametrize("text", ["doi:10.1234/abc.5", "DOI 10.1234%2Fabc", "見doi.org/abc", "１０.1234/abc"])
def test_holds_doi_outside_sources(translations, text):
    assert _codes_with_text(translations, text) == ["doi_not_in_sources"]


def test_doi_from_sources_passes(translations):
    translations["en"]["sections"]["weeklyNews"] = "DOI 10.1234/ABC. [a](https://doi.org/10.1234/abc)"
    translations["zh-TW"]["sections"]["weeklyNews"] = "DOI：10.1234/abc。說明"
    draft = _draft(translations)
    draft["sources"].append({"type": "news", "id": "x", "title": "x", "url": "https://doi.org/10.1234/abc"})
    assert _codes(draft) == []


@pytest.mark.parametrize(
    ("text", "arxiv_id"),
    [
        ("See arXiv:2608.12213.", "2608.12213"),
        ("見arXiv 2608.12213v2。", "2608.12213"),
        ("ａｒＸｉｖ：2608.12213", "2608.12213"),
        ("arXiv 論文編號（2608.12213）", "2608.12213"),
        ("**arXiv**: `2608.12213`", "2608.12213"),
        ("arxiv.org/abs/2608.12213", "2608.12213"),
        ("arxiv.org/pdf/2608.12213v1.pdf", "2608.12213"),
        ("arXiv:2608.00001 and 2608.12213", "2608.12213"),
        ("arXiv:quant-ph/9508027", "quant-ph/9508027"),
        ("arXiv:0704.0001", "0704.0001"),
    ],
)
def test_holds_arxiv_id_outside_sources(translations, text, arxiv_id):
    translations["fr"]["sections"]["weeklyNews"] = f"{text} {DISCLAIMERS['fr']}"
    reasons = evaluate_draft(_draft(translations), WEEKS)["reasons"]
    assert [(r["code"], r["where"]) for r in reasons] == [("arxiv_id_not_in_sources", "fr.sections.weeklyNews")]
    assert reasons[0]["message"].endswith(f"：{arxiv_id}")


@pytest.mark.parametrize(
    "text",
    [
        "arXiv:2608.00001",
        "arXiv 2608.00001v2, 2608.00001",
        "arxiv.org/abs/2608.00002",
        "Qiskit 2608.12213 and version 1.2.3",
        "Posted to arXiv on 2026.08.15",
        "arXiv listed 1234 papers, up 12.5%",
    ],
)
def test_source_arxiv_ids_and_other_numbers_pass(translations, text):
    assert _codes_with_text(translations, f"{text} {DISCLAIMERS['en']}") == []


def test_arxiv_id_matches_a_versioned_source(translations):
    translations["en"]["sections"]["weeklyNews"] = f"arXiv:2608.00003 {DISCLAIMERS['en']}"
    draft = _draft(translations)
    draft["sources"].append({"type": "arxiv", "id": "2608.00003v1", "title": "x", "url": "https://example.org/x"})
    assert "arxiv_id_not_in_sources" not in _codes(draft)


@pytest.mark.parametrize("language", LANGUAGES)
@pytest.mark.parametrize("missing", ["first", "second"])
def test_holds_paper_without_its_own_disclaimer(translations, language, missing):
    text = _papers(language, **{missing: False})
    # A repeated disclaimer on the other paper must not make up for it.
    text = text.replace(DISCLAIMERS[language], DISCLAIMERS[language] * 2)
    translations[language]["sections"]["selectedPapers"] = text
    reasons = evaluate_draft(_draft(translations), WEEKS)["reasons"]
    assert [(r["code"], r["where"]) for r in reasons] == [
        ("preprint_disclaimer_missing", f"{language}.sections.selectedPapers")
    ]
    assert ("2608.00001" if missing == "first" else "2608.00002") in reasons[0]["message"]


def test_disclaimer_may_come_before_the_link(translations):
    translations["en"]["sections"]["selectedPapers"] = (
        f"One (preprint, not peer-reviewed) [link]({PAPER_1})\n\nTwo (preprint, not peer-reviewed) [link]({PAPER_2})"
    )
    assert _codes(_draft(translations)) == []


@pytest.mark.parametrize(
    ("language", "text"),
    [
        ("zh-TW", "未經同儕審查的預印本"),
        ("zh-TW", "未經同行評審"),
        ("en", "Preprint, not yet peer-reviewed"),
        ("en", "It hasn't been peer reviewed"),
        ("fr", "préprint non évalué par les pairs"),
    ],
)
def test_disclaimer_wordings(translations, language, text):
    translations[language]["sections"]["selectedPapers"] = _papers(language).replace(DISCLAIMERS[language], text)
    assert _codes(_draft(translations)) == []


@pytest.mark.parametrize("text", ["This preprint is new.", "This paper is peer reviewed."])
def test_other_wordings_are_not_a_disclaimer(translations, text):
    translations["en"]["sections"]["selectedPapers"] = _papers("en").replace(DISCLAIMERS["en"], text)
    assert _codes(_draft(translations)) == ["preprint_disclaimer_missing"]


@pytest.mark.parametrize("language", LANGUAGES)
@pytest.mark.parametrize("link", ["", f" [link]({PAPER_1})"])
@pytest.mark.parametrize("has_disclaimer", [True, False])
def test_deep_dive_always_needs_a_disclaimer(translations, language, link, has_disclaimer):
    note = DISCLAIMERS[language] if has_disclaimer else ""
    translations[language]["sections"]["literatureDeepDive"] = f"A walkthrough.{link} {note}"
    reasons = evaluate_draft(_draft(translations), WEEKS)["reasons"]
    assert [(r["code"], r["where"]) for r in reasons] == (
        [] if has_disclaimer else [("preprint_disclaimer_missing", f"{language}.sections.literatureDeepDive")]
    )


def test_deep_dive_needs_a_disclaimer_without_arxiv_sources(translations):
    for translation in translations.values():
        translation["sections"]["selectedPapers"] = "No papers this week."
    draft = _draft(translations)
    draft["sources"] = [source for source in draft["sources"] if source["type"] != "arxiv"]
    assert _codes(draft) == []
    translations["en"]["sections"]["literatureDeepDive"] = "A walkthrough."
    draft["content_md"] = serialize_brief(assemble_brief(translations))
    assert _codes(draft) == ["preprint_disclaimer_missing"]


@pytest.mark.parametrize("text", ["Paper one: a result.", "Some unnamed work."])
def test_holds_selected_papers_without_links_or_disclaimer(translations, text):
    translations["en"]["sections"]["selectedPapers"] = text
    assert _codes(_draft(translations)) == ["preprint_disclaimer_missing"]


@pytest.mark.parametrize(
    ("text", "code"),
    [
        ("更短的電路？", None),
        ("字" * 36 + "？", "translation_incomplete"),
        ("更短的電路。", "translation_incomplete"),
        ("", "translation_incomplete"),
        (None, "translation_incomplete"),
        ("**更短**的電路？", "summary_not_plain_text"),
    ],
)
def test_checks_the_question_title_only_when_present(translations, text, code):
    translations["zh-TW"]["questionTitle"] = text
    assert _codes(_draft(translations)) == ([code] if code else [])


@pytest.mark.parametrize("field", ["summary", "deepDiveSummary", "questionTitle"])
@pytest.mark.parametrize("text", ["**Bold** news.", "Depth $p$ matters.", f"詳見{PAPER_1}"])
def test_holds_summary_with_markup(translations, field, text):
    translations["zh-TW"][field] = text
    assert _codes(_draft(translations)) == ["summary_not_plain_text"]


@pytest.mark.parametrize("language", LANGUAGES)
def test_holds_missing_language(translations, language):
    del translations[language]
    assert _codes(_draft(translations)) == ["language_missing"]


@pytest.mark.parametrize(
    "change",
    [
        lambda t: t.pop("deepDiveSummary"),
        lambda t: t.update(summary="x" * 501),
        lambda t: t.update(sections="x"),
        lambda t: t["sections"].update(literatureDeepDive=" "),
        lambda t: t.update(conceptOfTheWeek=""),
    ],
)
def test_holds_incomplete_translation(translations, change):
    change(translations["fr"])
    assert _codes(_draft(translations)) == ["translation_incomplete"]


@pytest.mark.parametrize(
    "text", ["open $x_1 here", "open $$x", "$ x $", r"open \(x", r"x\)", r"open \[x", "$a\n\nb$", "about $2^n states"]
)
def test_holds_unbalanced_math(translations, text):
    assert _codes_with_text(translations, text) == ["math_unbalanced"]


@pytest.mark.parametrize(
    "text",
    [
        "$n$ 個位元",
        r"\(a\) and \[b\]",
        "$$\na\n$$",
        "`$x`",
        "```\n$x\n```",
        r"\$x",
        "US$5, $1,200.50, $3B, $5 million to $3 billion.",
    ],
)
def test_balanced_math_code_and_amounts_pass(translations, text):
    assert _codes_with_text(translations, text) == []


@pytest.mark.parametrize("language", LANGUAGES)
@pytest.mark.parametrize(
    ("formula", "code"),
    [
        ("$E_{\text{min}}$", "U+0009"),
        ("$\theta$", "U+0009"),
        ("$\frac{a}{b}$", "U+000C"),
        ("$\beta$", "U+0008"),
        ("$\\langle H \rangle$", "U+000D"),
        ("$x \neq y$", "U+000A"),
        ("$\nu$", "U+000A"),
        ("$a\x01$", "U+0001"),
        ("$$\n\text{x}\n$$", "U+0009"),
        ("$$\\langle H \rangle$$", "U+000D"),
        ("\\(a \times b\\)", "U+0009"),
        ("\\[a \times b\\]", "U+0009"),
    ],
)
def test_holds_control_characters_in_a_formula(translations, language, formula, code):
    translations[language]["sections"]["weeklyNews"] = f"Good $x$, then {formula} here."
    reasons = [
        reason
        for reason in evaluate_draft(_draft(translations), WEEKS)["reasons"]
        if reason["code"] == "math_control_character"
    ]
    assert [reason["where"] for reason in reasons] == [f"{language}.sections.weeklyNews"]
    assert code in reasons[0]["message"]
    assert json.dumps(formula, ensure_ascii=False) in reasons[0]["message"]


@pytest.mark.parametrize(
    "text",
    [
        r"$E_{\text{min}} \neq \theta$ and \(\langle H \rangle\)",
        "$$\na\n$$",
        "$$\r\na\r\n$$",
        "\\[\na\n\\]",
        "Cell\tone\n$x$\nnext\tline $y$\tend",
        "`$a\tb$`",
        "```\n$a\tb$\n```",
    ],
)
def test_whitespace_outside_inline_formulas_passes(translations, text):
    assert _codes_with_text(translations, text) == []


@pytest.mark.parametrize("language", ["zh-TW", "en"])
@pytest.mark.parametrize(
    ("report", "code"),
    [
        (None, "critic_missing"),
        (_critic("needs_review"), "critic_not_passed"),
        (_critic(unsupported_claims=["x"]), "critic_not_passed"),
        ({"status": "pass"}, "critic_not_passed"),
    ],
)
def test_holds_when_critic_does_not_pass(translations, language, report, code):
    draft = _draft(translations)
    draft["qa_report"][language] = report
    assert _codes(draft) == [code]


def test_french_critic_is_not_required(translations):
    assert _codes(_draft(translations, qa_report={"zh-TW": _critic(), "en": _critic()})) == []


def test_holds_without_any_critic_report(translations):
    assert _codes(_draft(translations, qa_report=None)) == ["critic_missing"]


@pytest.mark.parametrize("text", ["[SAMPLE] item", r"\[sample\] item", "［SAMPLE］ item"])
def test_holds_sample_content(translations, text):
    assert _codes_with_text(translations, text) == ["sample_content"]


def test_holds_sample_in_draft_title(translations):
    assert _codes(_draft(translations, title="[SAMPLE] Brief")) == ["sample_content"]


def test_holds_published_week(translations):
    assert _codes(_draft(translations), {"2026-W33"}) == ["week_already_published"]


def test_reports_week_rule_as_skipped_without_input(translations):
    report = evaluate_draft(_draft(translations))
    assert (report["result"], report["skipped"]) == ("pass", ["week_already_published"])


@pytest.mark.parametrize("week", [None, "2026-33", "2026-W54"])
def test_holds_invalid_week(translations, week):
    assert _codes(_draft(translations, week_label=week)) == ["invalid_week"]


@pytest.mark.parametrize("sources", [None, [], [{"type": "news"}], [{"url": "javascript:x"}]])
def test_holds_invalid_sources(translations, sources):
    assert "invalid_sources" in _codes(_draft(translations, sources=sources))


@pytest.mark.parametrize(
    "content", [None, "", "{", "[]", "<p>x</p>", '{"format": "mrama-weekly-brief-v1", "contentType": "markdown"}']
)
def test_holds_invalid_brief(translations, content):
    assert _codes(_draft(translations, content_md=content)) == ["invalid_brief"]


def test_holds_brief_that_is_already_html(translations):
    brief = {**assemble_brief(translations), "contentType": "html"}
    assert _codes(_draft(translations, content_md=json.dumps(brief))) == ["invalid_brief"]


def test_reports_every_reason_at_once(translations):
    del translations["fr"]
    translations["en"]["sections"]["weeklyNews"] = "[a](https://evil.example)"
    assert _codes(_draft(translations, qa_report={}), {"2026-W33"}) == [
        "critic_missing",
        "language_missing",
        "link_not_in_sources",
        "week_already_published",
    ]


@pytest.mark.parametrize("raw", ['["2026-W32", "2026-W33"]', "2026-W32\n2026-W33\n"])
def test_parse_published_weeks(raw):
    assert parse_published_weeks(raw) == {"2026-W32", "2026-W33"}


def _write(path: Path, content: object) -> str:
    path.write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")
    return str(path)


def test_cli_pass_and_hold(translations, tmp_path, capsys):
    draft = _write(tmp_path / "draft.json", _draft(translations))
    assert main([draft, "--published-weeks", _write(tmp_path / "a.txt", "2026-W32\n")]) == 0
    assert json.loads(capsys.readouterr().out)["result"] == "pass"
    assert main([draft, "--published-weeks", _write(tmp_path / "b.json", ["2026-W33"])]) == 2
    assert json.loads(capsys.readouterr().out)["result"] == "hold"


@pytest.mark.parametrize("content", ["not json", "[]"])
def test_cli_error_on_unreadable_draft(tmp_path, content):
    assert main([_write(tmp_path / "draft.json", content)]) == 1


def test_cli_error_on_bad_inputs(translations, tmp_path):
    draft = _write(tmp_path / "draft.json", _draft(translations))
    assert main([str(tmp_path / "missing.json")]) == 1
    # A label that can never match would silently disable the rule.
    assert main([draft, "--published-weeks", _write(tmp_path / "w.txt", "weekly-news-w33")]) == 1
    with pytest.raises(SystemExit) as usage_error:
        main([])
    assert usage_error.value.code == 1


def test_module_entry_point(translations, tmp_path):
    draft = _write(tmp_path / "draft.json", _draft(translations, qa_report={}))
    result = subprocess.run(
        [sys.executable, "-m", "scripts.processing.publish_gate", draft],
        cwd=Path(__file__).resolve().parents[2],
        capture_output=True,
        encoding="utf-8",
    )
    assert result.returncode == 2, result.stderr
    assert "critic 報告" in json.loads(result.stdout)["reasons"][0]["message"]
