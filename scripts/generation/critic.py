"""QA review of a finished translation against its grounding sources.

Runs as its own OpenAI call per language, same reasoning as teacher.py and
concept.py -- a critic reviewing content in the same context it was written
in would be a materially weaker check than a fresh pass. This module does NOT
revise anything (generate_news.py may have summary_rewriter.py replace a
rejected summary, then asks for a new review): the report is surfaced to the human reviewer in
/admin (see NewsDraftReviewPage.tsx), who already gates every draft before
publish. A failed critic call just means that language's report is absent,
never a failed generation run.

One check does not need the model: whether `summary` / `deepDiveSummary` just
repeat the opening of the body. That is computed here and merged into the
report as "needs_review", which publish_gate.py holds.
"""

from __future__ import annotations

import json
import re
import unicodedata

from scripts.generation.prompt import format_deep_dive, format_news, format_papers
from scripts.generation.tex import loads_model_json
from scripts.generation.writer import generate_draft

MAX_REVIEW_ATTEMPTS = 3
CRITIC_MODEL = "gpt-4o-mini"

LANGUAGE_LABELS = {"zh-TW": "Traditional Chinese", "en": "English", "fr": "French"}
VALID_STATUSES = ("pass", "needs_review")
LIST_FIELDS = ("unsupported_claims", "numerical_mismatches", "missing_caveats", "overclaiming", "other_issues")

# Plain-text field -> the section it introduces.
SUMMARY_SECTIONS = {"summary": "weeklyNews", "deepDiveSummary": "literatureDeepDive"}
# Share of adjacent-token pairs in common, relative to the shorter text.
# Measured on the entries in src/data/news.ts: summaries cut from the body
# scored 0.99-1.0, while independently written ones scored at most 0.23
# against the first paragraph of these two sections. 0.6 sits between the two,
# leaving room for shared paper titles and terms while still catching a copy
# with a few words changed. A real paraphrase scores low and is not caught.
MAX_SUMMARY_OVERLAP = 0.6
# Shorter blocks are labels ("**What Happened:**"), not paragraphs.
MIN_PARAGRAPH_TOKENS = 8
# CJK has no spaces, so each character is a token; elsewhere a word is.
_TOKEN = re.compile(r"[\u3400-\u9fff]|[^\W_\u3400-\u9fff]+")

CRITIC_SYSTEM_TEMPLATE = """You are a fact-checking editor reviewing a finished {language_label} weekly quantum brief before it goes to a human for final approval. You did not write this content -- review it critically against the grounding sources below, the same way an external fact-checker would.

The "summary" and "deepDiveSummary" fields are published on their own as the introductions of two articles, so review them as carefully as the body.

WHAT TO CHECK
1. Unsupported claims: statements in the content not backed by the grounding sources. Go through "summary" and "deepDiveSummary" one factual claim at a time and ask whether the grounding sources support it; the same claim appearing in the body is not support. Report each unsupported one in "unsupported_claims", starting the entry with the field name, e.g. "summary: ...". "questionTitle" (if present) is a headline on the homepage: report it the same way if it asks something the paper does not ask, or implies a claim or result the grounding sources do not support.
2. Numerical mismatches: any number, metric, or count in the content that doesn't match the grounding sources.
3. Missing caveats: places where a caveat the sources support (e.g. preprint/not peer-reviewed, simulator vs. hardware, physical vs. logical qubits) is absent from the content.
4. Overclaiming: hype language (breakthrough, revolutionary, groundbreaking, proves, demonstrates) not justified by the sources' own framing.
5. Other issues: anything else a careful fact-checker would flag (unclear attribution, confusing author claims with verified findings, etc.)

ONE EXCEPTION: the "Concept of the Week" section (if present) is a general educational explainer, not a claim traceable to a specific source the way the other sections are. For it, only check for hype language and whether its "Why It Appears This Week" subsection genuinely connects to something in the grounding sources below -- do not flag it for lacking direct source support elsewhere in the explainer.

GROUNDING SOURCES (this week's actual papers/news, and the full-text paper analysis if one exists)

=== PAPERS ===
{formatted_papers}

=== NEWS ===
{formatted_news}
{deep_dive_block}

CONTENT TO REVIEW

=== summary ===
{summary}

=== deepDiveSummary ===
{deep_dive_summary}

=== questionTitle ===
{question_title}

=== weeklyNews ===
{weekly_news}

=== selectedPapers ===
{selected_papers}

=== literatureDeepDive ===
{literature_deep_dive}
{concept_block}

Return one JSON object only, in English regardless of the content's language (this report is for internal review, not publication). Do not wrap it in a Markdown code fence. Use this exact shape:
{{
  "status": "pass" or "needs_review",
  "score": 0.0 to 1.0,
  "unsupported_claims": ["..."],
  "numerical_mismatches": ["..."],
  "missing_caveats": ["..."],
  "overclaiming": ["..."],
  "other_issues": ["..."],
  "summary": "one paragraph overall assessment"
}}
Empty lists are fine and expected when nothing is wrong in that category. "status" should be "needs_review" whenever any list is non-empty with a genuine issue, not just for stylistic nitpicks.
"""


def build_critic_prompt(translation: dict, papers: list[dict], news: list[dict], deep_dive: dict | None, language: str) -> str:
    concept = translation.get("conceptOfTheWeek")
    concept_block = f"\n=== conceptOfTheWeek ===\n{concept}\n" if concept else ""
    return CRITIC_SYSTEM_TEMPLATE.format(
        language_label=LANGUAGE_LABELS[language],
        formatted_papers=format_papers(papers) if papers else "(none)",
        formatted_news=format_news(news) if news else "(none)",
        deep_dive_block=format_deep_dive(deep_dive, translation.get("title", "")),
        summary=translation.get("summary") or "(none)",
        deep_dive_summary=translation.get("deepDiveSummary") or "(none)",
        question_title=translation.get("questionTitle") or "(none)",
        weekly_news=translation["sections"]["weeklyNews"],
        selected_papers=translation["sections"]["selectedPapers"],
        literature_deep_dive=translation["sections"]["literatureDeepDive"],
        concept_block=concept_block,
    )


def _tokens(text: str) -> list[str]:
    text = re.sub(r"\]\([^)]*\)", "]", text)  # keep a Markdown link's text, drop its URL
    return _TOKEN.findall(unicodedata.normalize("NFKC", text).casefold())


def first_paragraph(markdown: str) -> str:
    body = re.sub(r"^ {0,3}#{1,6}\s.*$", "", markdown, flags=re.MULTILINE)
    for block in re.split(r"\n\s*\n", body):
        if len(_tokens(block)) >= MIN_PARAGRAPH_TOKENS:
            return block
    return ""


def _overlap(first: str, second: str) -> float:
    pairs = [set(zip(tokens, tokens[1:])) for tokens in (_tokens(first), _tokens(second))]
    shorter = min(len(pairs[0]), len(pairs[1]))
    return len(pairs[0] & pairs[1]) / shorter if shorter else 0.0


def find_repeated_summaries(translation: dict) -> list[str]:
    """Return one reason per summary field that repeats its section's first paragraph."""
    reasons = []
    for field, section in SUMMARY_SECTIONS.items():
        overlap = _overlap(translation.get(field) or "", first_paragraph(translation["sections"][section]))
        if overlap >= MAX_SUMMARY_OVERLAP:
            reasons.append(f"{field}: repeats the first paragraph of {section} ({overlap:.0%} overlap)")
    return reasons


def _strip_code_fence(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def parse_qa_report(raw: str) -> dict:
    text = _strip_code_fence(raw)
    try:
        data = loads_model_json(text)
    except json.JSONDecodeError as error:
        raise ValueError("OpenAI returned invalid QA report JSON") from error

    if not isinstance(data, dict):
        raise ValueError("QA report must be a JSON object")
    if data.get("status") not in VALID_STATUSES:
        raise ValueError(f"QA report status must be one of {VALID_STATUSES}")
    score = data.get("score")
    if not isinstance(score, (int, float)) or isinstance(score, bool) or not (0.0 <= score <= 1.0):
        raise ValueError("QA report score must be a number between 0 and 1")
    for field in LIST_FIELDS:
        if not isinstance(data.get(field), list):
            raise ValueError(f"QA report.{field} must be a list (can be empty)")
    if not isinstance(data.get("summary"), str) or not data["summary"].strip():
        raise ValueError("QA report summary must be a non-empty string")

    return data


def review_translation(
    translation: dict, papers: list[dict], news: list[dict], deep_dive: dict | None, language: str
) -> dict:
    """Return the validated QA report, retrying on validation failure.

    Repeated summaries are added to the report rather than raised: asking the
    critic again cannot change the text, and a raise would lose the reason.
    """
    prompt = build_critic_prompt(translation, papers, news, deep_dive, language)

    last_error: ValueError | None = None
    for attempt in range(1, MAX_REVIEW_ATTEMPTS + 1):
        try:
            generated = generate_draft(prompt, model=CRITIC_MODEL)
            report = parse_qa_report(generated)
            break
        except ValueError as error:
            last_error = error
            print(f"QA report 未通過驗證（{language}，第 {attempt} 次嘗試）：{error}")
    else:
        assert last_error is not None
        raise last_error

    repeated = find_repeated_summaries(translation)
    if repeated:
        report["status"] = "needs_review"
        report["other_issues"] = [*report["other_issues"], *repeated]
    return report
