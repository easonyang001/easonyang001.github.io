"""Rewrite one rejected `summary` / `deepDiveSummary`, leaving the rest alone.

critic.py decides what is wrong; this makes a single attempt at a replacement
and validates it. How many attempts to spend, and what to do when none works,
is up to generate_news.py.
"""

from __future__ import annotations

import json
import re

from scripts.generation.brief import DEEP_DIVE_SUMMARY_MAX_CHARS, SUMMARY_MAX_CHARS, validate_translation
from scripts.generation.critic import LANGUAGE_LABELS, SUMMARY_SECTIONS, first_paragraph
from scripts.generation.prompt import format_deep_dive, format_news, format_papers
from scripts.generation.tex import loads_model_json
from scripts.generation.writer import generate_draft

REWRITE_MODEL = "gpt-4o-mini"

MAX_CHARS = {"summary": SUMMARY_MAX_CHARS, "deepDiveSummary": DEEP_DIVE_SUMMARY_MAX_CHARS}
ROLES = {
    "summary": "the summary of the whole weekly issue, in 2-3 complete sentences",
    "deepDiveSummary": (
        "the introduction of the issue's paper deep dive, in 1-2 complete sentences: "
        "what the paper asks and why it is worth reading"
    ),
}

# The critic is told to start an entry with the field name ("summary: ...").
_CLAIM_FIELD = re.compile(r"\W*(summary|deepDiveSummary)\W*?[:\uff1a]\s*(.+)", re.IGNORECASE | re.DOTALL)

REWRITE_TEMPLATE = """An editor rejected one field of a weekly quantum research brief. Rewrite only that field, in {language_label}. It is {role}.

RULES
- Write a plain-text summary of at most {max_chars} characters, in one paragraph. No Markdown, links or URLs, HTML, LaTeX or math notation, and no $ character -- write amounts as "USD 5 million".
- Do not repeat the opening paragraph below: it is printed right after this field. Use your own wording and sentence structure.
- Use only facts in the sources below. The current text and the opening paragraph are not sources. Keep the sources' caveats and uncertainty, and use no hype language.
- Stay on the same subject as the current text.
{claims_block}
=== CURRENT TEXT (rejected) ===
{current}

=== OPENING PARAGRAPH (do not repeat) ===
{opening}

SOURCES

=== PAPERS ===
{formatted_papers}

=== NEWS ===
{formatted_news}
{deep_dive_block}

Return one JSON object only. Do not wrap it in a Markdown code fence:
{{
  "text": "the rewritten field"
}}
"""


def unsupported_summary_claims(report: dict) -> dict[str, list[str]]:
    """Group the critic's unsupported claims by the summary field they name."""
    names = {field.casefold(): field for field in SUMMARY_SECTIONS}
    claims: dict[str, list[str]] = {}
    for entry in report.get("unsupported_claims") or []:
        match = _CLAIM_FIELD.match(entry) if isinstance(entry, str) else None
        if match:
            claims.setdefault(names[match[1].casefold()], []).append(match[2].strip())
    return claims


def build_rewrite_prompt(
    translation: dict,
    field: str,
    papers: list[dict],
    news: list[dict],
    deep_dive: dict | None,
    language: str,
    claims: list[str] | None = None,
) -> str:
    claims_block = ""
    if claims:
        listed = "\n".join(f"- {claim}" for claim in claims)
        claims_block = f"\nREMOVE THESE (the sources do not support them; do not restate them in other words)\n{listed}\n"
    return REWRITE_TEMPLATE.format(
        language_label=LANGUAGE_LABELS[language],
        role=ROLES[field],
        max_chars=MAX_CHARS[field],
        claims_block=claims_block,
        current=translation[field],
        opening=first_paragraph(translation["sections"][SUMMARY_SECTIONS[field]]) or "(none)",
        formatted_papers=format_papers(papers) if papers else "(none)",
        formatted_news=format_news(news) if news else "(none)",
        deep_dive_block=format_deep_dive(deep_dive, translation.get("title", "")),
    )


def rewrite_summary(
    translation: dict,
    field: str,
    papers: list[dict],
    news: list[dict],
    deep_dive: dict | None,
    language: str,
    claims: list[str] | None = None,
) -> str:
    """Return a replacement for one field. Raises ValueError if it is unusable."""
    prompt = build_rewrite_prompt(translation, field, papers, news, deep_dive, language, claims)
    try:
        data = loads_model_json(generate_draft(prompt, model=REWRITE_MODEL))
    except json.JSONDecodeError as error:
        raise ValueError(f"OpenAI returned invalid {language}.{field} rewrite JSON") from error
    if not isinstance(data, dict) or not isinstance(data.get("text"), str):
        raise ValueError(f'{language}.{field} rewrite must be {{"text": string}}')
    text = data["text"].strip()
    validate_translation(language, {**translation, field: text})
    return text
