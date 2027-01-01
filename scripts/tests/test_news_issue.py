from __future__ import annotations

import json
import subprocess
from types import SimpleNamespace

import pytest

from scripts import news_issue


class FakeGh:
    """Stands in for the `gh` CLI: answers `gh api` and records every call."""

    def __init__(self) -> None:
        self.calls: list[tuple[list[str], str | None]] = []
        self.issues: list[dict] = []
        self.jobs: list[dict] = []
        self.annotations: dict[int, list[dict]] = {}

    def __call__(self, args, *, input=None, **_kwargs):
        assert args[0] == "gh"
        self.calls.append((args[1:], input))
        return SimpleNamespace(stdout=self._answer(args[1:], input))

    def _answer(self, args: list[str], stdin: str | None) -> str:
        if args[0] == "api":
            path = args[1]
            assert path.startswith("repos/owner/repo/")
            if "/issues?" in path:
                assert "state=open" in path
                label = path.split("labels=")[1].split("&")[0]
                return json.dumps([issue for issue in self.issues if issue["label"] == label])
            if "/jobs?" in path:
                assert "/actions/runs/42/attempts/2/" in path
                return json.dumps({"jobs": self.jobs})
            job_id = int(path.split("/check-runs/")[1].split("/")[0])
            if job_id not in self.annotations:
                raise subprocess.CalledProcessError(1, args)
            return json.dumps(self.annotations[job_id])
        if args[:2] == ["issue", "create"]:
            number = len(self.issues) + 1
            title, label = args[args.index("--title") + 1], args[args.index("--label") + 1]
            self.issues.append({"number": number, "title": title, "label": label, "body": stdin})
            return f"https://github.com/owner/repo/issues/{number}\n"
        return ""

    def ran(self, *prefix: str) -> list[tuple[list[str], str | None]]:
        return [call for call in self.calls if call[0][: len(prefix)] == list(prefix)]


@pytest.fixture
def gh(monkeypatch) -> FakeGh:
    fake = FakeGh()
    monkeypatch.setattr(news_issue.subprocess, "run", fake)
    monkeypatch.setenv("GH_REPO", "owner/repo")
    monkeypatch.setenv("GITHUB_RUN_ID", "42")
    monkeypatch.setenv("GITHUB_RUN_ATTEMPT", "2")
    monkeypatch.setenv("RUN_URL", "https://github.com/owner/repo/actions/runs/42")
    monkeypatch.setenv("WEEK", "2026-W53")
    return fake


def _job(job_id: int, name: str, conclusion: str | None, **steps: str) -> dict:
    return {
        "id": job_id,
        "name": name,
        "conclusion": conclusion,
        "steps": [{"name": step, "conclusion": result} for step, result in steps.items()],
    }


def _error(message: str, level: str = "failure") -> dict:
    return {"annotation_level": level, "message": message}


def test_failure_names_the_job_step_run_and_cause(gh) -> None:
    gh.jobs = [
        _job(1, "generate", "failure", Install="success", Generate="failure", Validate="skipped"),
        _job(2, "publish", "skipped"),
        _job(3, "notify-failure", None),
    ]
    gh.annotations[1] = [
        _error("Node.js 20 is deprecated", "warning"),
        _error("News automation failed at stage [fetch]: ConnectError: ***"),
        _error("Process completed with exit code 1."),
    ]
    assert news_issue.main(["failure"]) == 0

    (issue,) = gh.issues
    assert "2026-W53" in issue["title"]
    assert issue["label"] == "news-automation-failure"
    assert "`generate`" in issue["body"] and "`Generate`" in issue["body"]
    assert "stage [fetch]: ConnectError: ***" in issue["body"]
    assert "https://github.com/owner/repo/actions/runs/42" in issue["body"]
    for noise in ("publish", "notify-failure", "exit code", "deprecated"):
        assert noise not in issue["body"]


def test_same_week_gets_a_comment_and_a_new_week_an_issue(gh, monkeypatch) -> None:
    gh.jobs = [_job(1, "generate", "failure", Generate="failure")]
    gh.annotations[1] = [_error("boom")]
    news_issue.main(["failure"])
    news_issue.main(["failure"])
    assert len(gh.issues) == 1
    ((args, body),) = gh.ran("issue", "comment")
    assert args[2] == "1" and "boom" in body

    monkeypatch.setenv("WEEK", "2027-W01")
    news_issue.main(["failure"])
    assert [issue["title"][-8:] for issue in gh.issues] == ["2026-W53", "2027-W01"]


def test_issue_is_opened_even_without_a_cause(gh) -> None:
    gh.jobs = [_job(1, "deploy", "cancelled", Wait="cancelled")]
    assert news_issue.main(["failure"]) == 0
    assert "`deploy`" in gh.issues[0]["body"]


def test_exit_code_is_shown_when_it_is_the_only_error(gh) -> None:
    gh.jobs = [_job(1, "publish", "failure", Build="failure")]
    gh.annotations[1] = [_error("Process completed with exit code 1.")]
    news_issue.main(["failure"])
    assert "exit code 1" in gh.issues[0]["body"]


@pytest.mark.parametrize("week", ["", "2026-W53\nx"])
def test_week_falls_back_to_the_current_one(monkeypatch, week) -> None:
    monkeypatch.setenv("WEEK", week)
    assert news_issue.re.fullmatch(r"\d{4}-W\d{2}", news_issue._week())


def test_quoted_text_cannot_add_markdown() -> None:
    assert news_issue._code("a` @someone\n# x") == "`a' @someone # x`"


def test_unknown_command_is_refused(gh) -> None:
    assert news_issue.main([]) == 2
    assert gh.calls == []


@pytest.fixture
def held(gh, monkeypatch) -> FakeGh:
    """A draft that the gate held."""
    reasons = [{"code": "unknown_link", "where": "en.issueSummary", "message": "`@someone`\n# not a heading"}]
    monkeypatch.setenv("DRAFT_ID", "31a07596-0000-4000-8000-000000000000")
    monkeypatch.setenv("GATE", "hold")
    monkeypatch.setenv("GATE_REASONS", json.dumps(reasons))
    monkeypatch.setenv("ADMIN_URL", "https://mrama.org/admin")
    monkeypatch.setenv("AUTOPUBLISH", "true")
    return gh


def test_review_lists_the_reasons_and_links_to_the_draft(held) -> None:
    assert news_issue.main(["review"]) == 0
    (issue,) = held.issues
    assert "2026-W53" in issue["title"]
    assert issue["label"] == "news-review"
    assert "https://mrama.org/admin/news-drafts/31a07596-0000-4000-8000-000000000000\n" in issue["body"]
    assert "- `unknown_link`（`en.issueSummary`）：`'@someone' # not a heading`" in issue["body"]
    assert "NEWS_ADMIN_URL" in issue["body"]


def test_second_held_draft_of_the_week_is_a_comment(held) -> None:
    news_issue.main(["review"])
    news_issue.main(["review"])
    assert len(held.issues) == 1
    assert len(held.ran("issue", "comment")) == 1


@pytest.mark.parametrize(
    ("env", "expected"),
    [
        ({"AUTOPUBLISH": ""}, "NEWS_AUTOPUBLISH"),
        ({"FORCE": "true"}, "force"),
        ({"PUBLISH": "draft-only"}, "draft-only"),
        ({}, "不是在 main"),
    ],
)
def test_review_explains_a_draft_that_passed(held, monkeypatch, env, expected) -> None:
    for name, value in {"GATE": "pass", "GATE_REASONS": "[]", **env}.items():
        monkeypatch.setenv(name, value)
    news_issue.main(["review"])
    assert expected in held.issues[0]["body"]
    assert "檢查結果\n" not in held.issues[0]["body"]
