"""Validation and serialization for multilingual weekly research briefs."""

from __future__ import annotations

import json
import re

from scripts.generation.tex import loads_model_json

BRIEF_FORMAT = "mrama-weekly-brief-v1"
LANGUAGES = ("zh-TW", "en", "fr")
SECTION_KEYS = ("weeklyNews", "selectedPapers", "literatureDeepDive")
TITLE_MAX_CHARS = 200
SUMMARY_MAX_CHARS = 500
DEEP_DIVE_SUMMARY_MAX_CHARS = 300
# The homepage shows it as a large heading, and Chinese characters are about
# twice as wide. The admin editor has the same limits in
# src/lib/news/weeklyBrief.ts.
QUESTION_TITLE_MAX_CHARS = {"zh-TW": 36, "en": 60, "fr": 60}
# Fields shown verbatim on the site (cards, page intros), so any markup would
# be visible to readers. The matching rules for the model are in prompt.py and
# translator.py.
PLAIN_TEXT_FIELDS = ("summary", "deepDiveSummary", "questionTitle")

_MARKUP_PATTERNS = (
    ("a link or URL", re.compile(
        r"\[[^\]\n]*\]\s?[(\[]"
        r"|https?://|\bftp://|\bmailto:|\bwww\."
        r"|\b[a-z0-9-]+\.(?:com|org|net|edu|gov|io|ai|dev)/"
        r"|\b10\.\d{4,9}/\S",
        # ASCII, so that \b also matches right after a Chinese character.
        re.IGNORECASE | re.ASCII,
    )),
    ("HTML", re.compile(r"</?[a-z][^<>]*>|<!--|&(?:#\w+|[a-z]{2,}\d*);", re.IGNORECASE)),
    ("math or a $ sign", re.compile(r"\$|\\[A-Za-z(\[]")),
    ("a Markdown list", re.compile(r"^\s*(?:[-*+\u2022]|\d{1,3}[.)])\s+", re.MULTILINE)),
    ("a Markdown heading", re.compile(r"^\s*#{1,6}\s", re.MULTILINE)),
    ("a Markdown quote, table or rule", re.compile(r"^\s*(?:>|\||(?:[-*_=]\s*){3,}$)", re.MULTILINE)),
    ("backticks", re.compile(r"`")),
    ("Markdown emphasis", re.compile(
        r"\*\*|~~"
        r"|\*(?=\S)[^*\n]*(?<=\S)\*"
        # Underscores inside identifiers (snake_case) are not emphasis.
        r"|(?<![A-Za-z0-9_])_+(?=[^\s_])[^\n]*?(?<=[^\s_])_+(?![A-Za-z0-9_])"
    )),
)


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


def validate_plain_text(label: str, text: str) -> None:
    """Raise ValueError if text contains Markdown, links, HTML or math markup."""
    for description, pattern in _MARKUP_PATTERNS:
        if pattern.search(text):
            raise ValueError(f"Weekly brief {label} must be plain text but contains {description}")


def validate_question_title(language: str, value: object) -> None:
    label = f"{language}.questionTitle"
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Weekly brief {label} must be a non-empty string")
    max_chars = QUESTION_TITLE_MAX_CHARS[language]
    if len(value) > max_chars:
        raise ValueError(f"Weekly brief {label} must not exceed {max_chars} characters")
    validate_plain_text(label, value)
    if "\n" in value.strip() or not value.rstrip().endswith(("?", "\uff1f")):
        raise ValueError(f"Weekly brief {label} must be one line ending with a question mark")


def settle_question_title(language: str, translation: dict, *, last_attempt: bool) -> None:
    """Require a valid questionTitle, but on the last attempt drop a bad one.

    The homepage has a fallback for it, so a title that is a few characters
    too long must not cost the whole issue.
    """
    try:
        validate_question_title(language, translation.get("questionTitle"))
    except ValueError as error:
        if not last_attempt:
            raise
        translation.pop("questionTitle", None)
        print(f"{language} 問句標題不合格，本期不使用：{error}")


def validate_translation(language: str, translation: dict) -> None:
    for field, max_chars in (
        ("title", TITLE_MAX_CHARS),
        ("summary", SUMMARY_MAX_CHARS),
        ("deepDiveSummary", DEEP_DIVE_SUMMARY_MAX_CHARS),
    ):
        if not isinstance(translation.get(field), str) or not translation[field].strip():
            raise ValueError(f"Weekly brief {language}.{field} must be a non-empty string")
        if len(translation[field]) > max_chars:
            raise ValueError(f"Weekly brief {language}.{field} must not exceed {max_chars} characters")
        if field in PLAIN_TEXT_FIELDS:
            validate_plain_text(f"{language}.{field}", translation[field])
    # Optional: older drafts do not have it.
    if "questionTitle" in translation:
        validate_question_title(language, translation["questionTitle"])
    sections = translation.get("sections")
    if not isinstance(sections, dict):
        raise ValueError(f"Weekly brief {language}.sections must be an object")
    for section in SECTION_KEYS:
        if not isinstance(sections.get(section), str) or not sections[section].strip():
            raise ValueError(f"Weekly brief {language}.sections.{section} must be non-empty")


def parse_generated_translation(language: str, raw: str, *, last_attempt: bool = False) -> dict:
    """Parse a single-language model response and reject incomplete or malformed translations.

    Each language is now generated in its own OpenAI call (see
    scripts/generation/prompt.py) so that the full brief's worth of content
    doesn't have to fit three languages into one response's token ceiling.
    """
    text = _strip_code_fence(raw)
    try:
        translation = loads_model_json(text)
    except json.JSONDecodeError as error:
        raise ValueError(f"OpenAI returned invalid {language} translation JSON") from error

    if not isinstance(translation, dict):
        raise ValueError(f"Weekly brief {language} translation must be an object")
    settle_question_title(language, translation, last_attempt=last_attempt)
    validate_translation(language, translation)
    return translation


def assemble_brief(translations: dict[str, dict]) -> dict:
    """Combine per-language translations (already validated) into a full brief."""
    return {"format": BRIEF_FORMAT, "contentType": "markdown", "translations": translations}


def serialize_brief(brief: dict) -> str:
    return json.dumps(brief, ensure_ascii=False, indent=2)
