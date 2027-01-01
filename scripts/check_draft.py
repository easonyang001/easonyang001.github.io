"""Run the publish gate on a draft stored in Supabase.

Used by .github/workflows/weekly_news.yml before anything is published:

    NEWS_DRAFT_ID=<uuid> python -m scripts.check_draft

Only reads. Exits 0 for both verdicts, because a held draft is a normal week,
and writes `gate`, `week_label` and `gate_reasons` to $GITHUB_OUTPUT. Any error
exits non-zero without a verdict, which the workflow never treats as a pass.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

from scripts.processing.publish_gate import evaluate_draft, parse_published_weeks
from scripts.storage.supabase_client import get_draft, init_supabase_client

NEWS_FILE = Path(__file__).resolve().parent.parent / "src" / "data" / "news.ts"
# Keeps the output far below what GitHub accepts; the log has the full list.
MAX_REASONS = 20

# Anchored to the start of a line: article text never starts one in this file.
_WEEKLY_SLUG = re.compile(r'^\s*slug:\s*"weekly-quantum-news-(\d{4}-w\d{2})(?:-[0-9a-f]{8})?"', re.MULTILINE)


def published_weeks(news_ts: str) -> set[str]:
    """Return the weeks whose brief is already on the site."""
    weeks = parse_published_weeks("\n".join(week.upper() for week in _WEEKLY_SLUG.findall(news_ts)))
    if not weeks:
        # The site has had weekly briefs since W32, so the format changed.
        raise ValueError("No weekly brief found in src/data/news.ts; cannot tell which weeks are published")
    return weeks


def _write_outputs(draft_id: str, report: dict) -> None:
    # JSON on one line, so text from a draft cannot add an output of its own.
    reasons = json.dumps(report["reasons"][:MAX_REASONS])
    week = report["weekLabel"] if re.fullmatch(r"\d{4}-W\d{2}", str(report["weekLabel"])) else ""

    if output := os.environ.get("GITHUB_OUTPUT"):
        with open(output, "a", encoding="utf-8") as file:
            file.write(f"gate={report['result']}\nweek_label={week}\ngate_reasons={reasons}\n")
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        verdict = "通過" if report["result"] == "pass" else "需要人工審核"
        lines = [f"## 週報 {week}：檢查{verdict}", "", f"草稿 id：`{draft_id}`", ""]
        # Codes only: the messages quote the draft, which is not Markdown-safe.
        lines += [f"- `{reason['code']}`（`{reason['where']}`）" for reason in report["reasons"][:MAX_REASONS]]
        with open(summary, "a", encoding="utf-8") as file:
            file.write("\n".join(lines) + "\n")


def main() -> int:
    draft_id = os.environ["NEWS_DRAFT_ID"]
    weeks = published_weeks(NEWS_FILE.read_text(encoding="utf-8"))
    draft = get_draft(init_supabase_client(), draft_id)
    if draft is None:
        print(f"::error::找不到草稿 {draft_id}")
        return 1

    report = evaluate_draft(draft, weeks)
    # Windows consoles default to a legacy code page that cannot print this.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    _write_outputs(draft_id, report)
    return 0


if __name__ == "__main__":
    sys.exit(main())
