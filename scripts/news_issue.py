"""Open one GitHub issue per week about the weekly news run, or comment on it.

Used by .github/workflows/weekly_news.yml:

    python scripts/news_issue.py failure    # a job of this run failed

Needs the `gh` CLI with GH_TOKEN and GH_REPO, and only the standard library, so
it works when installing the dependencies is what failed.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone

FAILURE_LABEL = "news-automation-failure"
LABELS = {FAILURE_LABEL: ("B60205", "Weekly news workflow failed")}

# A job that runs into its time limit ends as cancelled or timed_out.
FAILED = {"failure", "timed_out", "cancelled"}
MAX_TEXT = 500


def _gh(*args: str, stdin: str | None = None) -> str:
    result = subprocess.run(["gh", *args], input=stdin, stdout=subprocess.PIPE, encoding="utf-8", check=True)
    return result.stdout


def _code(text: object) -> str:
    """Return text as inline code, where it cannot mention people or add Markdown."""
    line = " ".join(str(text).replace("`", "'").split())
    return f"`{line[:MAX_TEXT] or '-'}`"


def _week() -> str:
    """The draft's week, or this week when the run failed before there was one."""
    week = os.environ.get("WEEK", "")
    if re.fullmatch(r"\d{4}-W\d{2}", week):
        return week
    year, number, _ = datetime.now(timezone.utc).isocalendar()
    return f"{year}-W{number:02d}"


def report(label: str, title: str, body: str) -> str:
    """Comment on the open issue with this label and title, or create it. Return its URL."""
    # Not `gh issue list --label`: that may use the search index, which lags.
    issues = json.loads(_gh("api", f"repos/{os.environ['GH_REPO']}/issues?state=open&labels={label}&per_page=100"))
    for issue in issues:
        if issue["title"] == title and "pull_request" not in issue:
            return _gh("issue", "comment", str(issue["number"]), "--body-file", "-", stdin=body).strip()

    color, description = LABELS[label]
    _gh("label", "create", label, "--color", color, "--description", description, "--force")
    return _gh("issue", "create", "--title", title, "--label", label, "--body-file", "-", stdin=body).strip()


def _causes(job_id: int) -> list[str]:
    """Return the `::error::` lines of a job, which are already redacted."""
    try:
        annotations = json.loads(_gh("api", f"repos/{os.environ['GH_REPO']}/check-runs/{job_id}/annotations?per_page=50"))
    except (subprocess.CalledProcessError, ValueError):
        # Still open the issue: the failure matters more than its cause.
        return []
    messages = [a["message"] for a in annotations if a["annotation_level"] == "failure"]
    # GitHub adds this one to every failed `run` step.
    return [m for m in messages if not m.startswith("Process completed with exit code")] or messages


def failure_body(week: str) -> str:
    run_path = f"repos/{os.environ['GH_REPO']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
    attempt = os.environ["GITHUB_RUN_ATTEMPT"]
    jobs = json.loads(_gh("api", f"{run_path}/attempts/{attempt}/jobs?per_page=100"))["jobs"]

    lines = [f"每週量子週報 {week} 的 workflow 執行失敗。", "", f"- 執行紀錄：{os.environ['RUN_URL']}（第 {attempt} 次嘗試）"]
    for job in jobs:
        if job["conclusion"] not in FAILED:
            continue
        steps = [step["name"] for step in job["steps"] if step["conclusion"] in FAILED]
        lines.append(f"- 失敗的 job：{_code(job['name'])}，步驟：{'、'.join(map(_code, steps)) or '（未知）'}")
        lines += [f"  - 原因：{_code(cause)}" for cause in _causes(job["id"]) or ["沒有 ::error:: 訊息，請看執行紀錄"]]
    lines += ["", "同一週再次失敗會在這個 issue 留言。處理完後請關閉。"]
    return "\n".join(lines) + "\n"


def main(argv: list[str]) -> int:
    week = _week()
    if argv == ["failure"]:
        url = report(FAILURE_LABEL, f"每週週報自動化失敗：{week}", failure_body(week))
    else:
        print("usage: news_issue.py failure", file=sys.stderr)
        return 2
    print(url)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
