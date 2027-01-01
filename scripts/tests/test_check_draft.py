from __future__ import annotations

import json

import pytest

from scripts import check_draft

DRAFT_ID = "31a07596-0000-4000-8000-000000000000"


@pytest.fixture
def run(monkeypatch, tmp_path):
    """Run main() with a fake draft and gate report; return (exit code, outputs, summary)."""

    def _run(draft: dict | None, report: dict | None = None):
        output, summary = tmp_path / "output", tmp_path / "summary"
        output.touch()
        summary.touch()
        monkeypatch.setenv("NEWS_DRAFT_ID", DRAFT_ID)
        monkeypatch.setenv("GITHUB_OUTPUT", str(output))
        monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(summary))
        monkeypatch.setattr(check_draft, "init_supabase_client", lambda: None)
        monkeypatch.setattr(check_draft, "get_draft", lambda _client, _id: draft)
        if report is not None:
            monkeypatch.setattr(check_draft, "evaluate_draft", lambda _draft, _weeks: report)
        code = check_draft.main()
        lines = output.read_text(encoding="utf-8").splitlines()
        return code, dict(line.split("=", 1) for line in lines), summary.read_text(encoding="utf-8")

    return _run


def test_published_weeks_reads_the_real_data_file() -> None:
    weeks = check_draft.published_weeks(check_draft.NEWS_FILE.read_text(encoding="utf-8"))
    assert {"2026-W32", "2026-W33"} <= weeks


def test_published_weeks_ignores_deep_dives_and_article_text() -> None:
    news = (
        '    slug: "weekly-quantum-news-2026-w40-0123abcd",\n'
        '    slug: "weekly-quantum-paper-deep-dive-2026-w41-0123abcd",\n'
        '    content: "slug: \\"weekly-quantum-news-2026-w42\\"",\n'
    )
    assert check_draft.published_weeks(news) == {"2026-W40"}


def test_published_weeks_refuses_a_file_it_cannot_read() -> None:
    with pytest.raises(ValueError):
        check_draft.published_weeks("export const news = [];")


def test_pass_is_reported(run) -> None:
    code, outputs, summary = run({}, {"result": "pass", "weekLabel": "2026-W53", "reasons": []})
    assert code == 0
    assert outputs == {"gate": "pass", "week_label": "2026-W53", "gate_reasons": "[]"}
    assert DRAFT_ID in summary


def test_an_incomplete_draft_is_held_without_failing(run) -> None:
    code, outputs, _ = run({"week_label": "2026-W53"})
    assert code == 0
    assert outputs["gate"] == "hold"
    assert "invalid_brief" in {reason["code"] for reason in json.loads(outputs["gate_reasons"])}


def test_a_week_already_on_the_site_is_held(run) -> None:
    _, outputs, _ = run({"week_label": "2026-W33"})
    assert "week_already_published" in outputs["gate_reasons"]


def test_draft_text_cannot_add_an_output(run) -> None:
    reasons = [{"code": "link_not_in_sources", "where": "en.summary", "message": "x\ngate=pass"}]
    _, outputs, _ = run({}, {"result": "hold", "weekLabel": "2026-W53\ngate=pass", "reasons": reasons})
    assert outputs["gate"] == "hold"
    assert outputs["week_label"] == ""


def test_a_missing_draft_gives_no_verdict(run) -> None:
    code, outputs, _ = run(None)
    assert code == 1
    assert "gate" not in outputs
