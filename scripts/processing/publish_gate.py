"""Deterministic publish gate for weekly news drafts.

Decides, without asking a model, whether a draft may be published
unattended. A draft that is held stays in /admin for a person to review, so
every rule fails closed: anything missing or unreadable is a reason to hold.

Pure and offline. The input is the `news_drafts` row written by
scripts/generate_news.py; weeks that are already live are passed in.

Usage:
    python -m scripts.processing.publish_gate draft.json [--published-weeks weeks.json]

The weeks file is a JSON array or one label per line (2026-W33). Prints a
JSON report and exits 0 (pass), 2 (hold) or 1 (the gate itself could not run).
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import unicodedata
from collections.abc import Iterable, Iterator
from pathlib import Path
from urllib.parse import unquote, urlsplit, urlunsplit

from scripts.generation.brief import (
    BRIEF_FORMAT,
    LANGUAGES,
    PLAIN_TEXT_FIELDS,
    SECTION_KEYS,
    validate_plain_text,
    validate_translation,
)

EXIT_PASS, EXIT_ERROR, EXIT_HOLD = 0, 1, 2
CRITIC_LANGUAGES = ("zh-TW", "en")

_WEEK_LABEL = re.compile(r"\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])")
_SAMPLE = re.compile(r"\[\s*sample\s*\\?\]", re.IGNORECASE)

# Parentheses inside a URL are kept only when balanced, as Markdown does.
_BARE_URL = re.compile(
    r"(?<![A-Za-z0-9])(?:(?:https?|ftp)://|(?<![/.@-])www\.)(?:[^\s<>\"'`\[\]()]|\([^\s<>\"'`()]*\))+",
    re.IGNORECASE,
)
_MARKDOWN_TARGET = re.compile(r"\]\(\s*(<[^>\n]*>|(?:[^\s()]|\([^\s()]*\))*)")
_REFERENCE_TARGET = re.compile(r"^[ \t]*\[[^\]\n]+\]:\s*(\S+)", re.MULTILINE)
_HTML_TARGET = re.compile(r"<[a-z][^>]*?\b(?:href|src)\s*=\s*[\"']?([^\s\"'>]*)", re.IGNORECASE)
_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")
_URL_TRAILING = ".,;:!?*_~"

_DOI = re.compile(r"(?<![\d.])10\.\d{4,9}/[^\s<>\"'`\[\](){}]+|(?<![A-Za-z0-9-])doi\.org/[^\s<>\"'`\[\](){}]+", re.IGNORECASE)

# 2608.12213v2, or quant-ph/9508027 from before 2007.
_ARXIV_ID = r"(?:\d{4}\.\d{4,5}|[a-z][a-z-]*(?:\.[a-z]{2})?/\d{7})(?:v\d+)?(?!\d|\.\d)"
# A bare number may be anything, so an id counts only shortly after "arXiv",
# which includes arxiv.org addresses, or as the next item of such a list.
_ARXIV_MENTION = re.compile(
    rf"(?<![a-z])arxiv[^\d]{{0,20}}?{_ARXIV_ID}(?:[^\d]{{1,8}}?{_ARXIV_ID})*", re.IGNORECASE
)
_ARXIV_ID_ONLY = re.compile(_ARXIV_ID, re.IGNORECASE)

_NOT_PEER_REVIEWED = {
    "zh-TW": re.compile(r"(?:未|沒有)[^。；\n]{0,8}(?:同行|同儕|同業)[^。；\n]{0,4}[審評]"),
    "en": re.compile(
        r"(?:\b(?:not|never|without|awaiting|yet to|no)\b|n['\u2019]t\b)[^.\n]{0,40}\bpeer[\s\u2010-\u2015-]*review"
        r"|\bnon[\s\u2010-\u2015-]*peer[\s\u2010-\u2015-]*review",
        re.IGNORECASE,
    ),
    "fr": re.compile(
        r"\b(?:pas|non|sans|jamais|attente)\b[^.\n]{0,60}(?:\bpairs\b|\bcomité de lecture\b)", re.IGNORECASE
    ),
}

# Same rules as CODE / TEX in server/src/weeklyBrief.ts, which decides what
# the site treats as a formula. Keep the two in step.
_CODE_OR_TEX = re.compile(
    r"^[ \t]*(?P<fence>`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*(?P=fence)[`~]*[ \t\r]*$|\Z)"
    r"|(?<!`)(?P<ticks>`+)(?!`)(?:(?!\n[ \t\r]*\n)[\s\S])+?(?<!`)(?P=ticks)(?!`)"
    r"|\$\$(?:\\.|(?!\n[ \t\r]*\n)[^$\\]|\\\n)+?\$\$"
    r"|\\\[(?:(?!\n[ \t\r]*\n)[\s\S])+?\\\]"
    r"|\\\((?:(?!\n[ \t\r]*\n)[\s\S])+?\\\)"
    r"|(?<![A-Za-z0-9_$])\$(?![\s$])(?:\\.|(?!\n[ \t\r]*\n)[^$\\])+?(?<!\s)\$(?![A-Za-z0-9_$])"
    r"|\\(?P<escaped>[^\n])",
    re.MULTILINE,
)
# Left behind when a model does not escape TeX backslashes in its JSON:
# "\text" is read as TAB + "ext", "\rangle" as CR + "angle". A line break is
# normal in display math; inline math has no reason to contain one.
_CONTROL_IN_DISPLAY = re.compile(r"[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]|\r(?!\n)")
_CONTROL_IN_INLINE = re.compile(r"[\x00-\x1f\x7f]")
# "$" + TAB + "heta$" does not count as a formula because of the whitespace.
_BROKEN_OPENING = re.compile(r"(?<=(?<!\$)\$)[\t\n\r\f](?=[A-Za-z])")
# "$5 million" is an amount; "$2^n" is a formula missing its closing "$".
_AMOUNT = re.compile(
    r"\$\s?\d+(?:[.,]\d+)*(?:\s?(?:[KMBT]|bn|mn|tn)\b)?(?!\d|[.,]\d|[A-Za-z]|\s*[\^\\{}_=+*])",
    re.IGNORECASE,
)


def _reason(code: str, where: str, message: str) -> dict:
    return {"code": code, "where": where, "message": message}


def _strings(value: object, path: str) -> Iterator[tuple[str, str]]:
    if isinstance(value, str):
        yield path, value
    elif isinstance(value, dict):
        for key, child in value.items():
            yield from _strings(child, f"{path}.{key}" if path else str(key))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from _strings(child, f"{path}[{index}]")


def _normalize_url(url: str) -> str:
    """Compare URLs without scheme, host case, fragment or trailing slash."""
    url = html.unescape(url).strip()
    if url.lower().startswith("www."):
        url = f"https://{url}"
    try:
        parts = urlsplit(url)
    except ValueError:
        return url
    if parts.scheme.lower() not in ("http", "https"):
        return url
    return urlunsplit(("https", parts.netloc.lower(), parts.path.rstrip("/"), parts.query, ""))


def _find_links(text: str) -> list[str]:
    text = html.unescape(text)
    links = [match.strip("<>").strip() for match in _MARKDOWN_TARGET.findall(text)]
    links += [match.strip("<>") for match in _REFERENCE_TARGET.findall(text)]
    links += _HTML_TARGET.findall(text)
    links += [match.rstrip(_URL_TRAILING) for match in _BARE_URL.findall(text)]
    links += _EMAIL.findall(_BARE_URL.sub(" ", text))
    return list(dict.fromkeys(links))


def _find_dois(text: str) -> set[str]:
    text = unicodedata.normalize("NFKC", unquote(html.unescape(text)))
    found = set()
    for match in _DOI.findall(text):
        doi = re.sub(r"^doi\.org/", "", match, flags=re.IGNORECASE)
        # Prose that follows a DOI without a space is not part of it.
        found.add(re.split(r"[^\x21-\x7e]", doi)[0].rstrip(_URL_TRAILING).lower())
    return found


def _find_arxiv_ids(text: str) -> set[str]:
    """Return the arXiv ids named in the text, without their version."""
    text = unicodedata.normalize("NFKC", unquote(html.unescape(text)))
    return {
        re.sub(r"v\d+$", "", arxiv_id.lower())
        for mention in _ARXIV_MENTION.findall(text)
        for arxiv_id in _ARXIV_ID_ONLY.findall(mention)
    }


def _check_links(texts: list[tuple[str, str]], sources: list[dict]) -> list[dict]:
    allowed = {_normalize_url(source["url"]) for source in sources}
    return [
        _reason("link_not_in_sources", where, f"連結不在本週來源清單：{link or '（空白連結）'}")
        for where, text in texts
        for link in _find_links(text)
        if _normalize_url(link) not in allowed
    ]


def _check_dois(texts: list[tuple[str, str]], sources: list[dict]) -> list[dict]:
    allowed = {doi for _, text in _strings(sources, "") for doi in _find_dois(text)}
    return [
        _reason("doi_not_in_sources", where, f"DOI 不在本週來源中：{doi}")
        for where, text in texts
        for doi in sorted(_find_dois(text) - allowed)
    ]


def _check_arxiv_ids(texts: list[tuple[str, str]], sources: list[dict]) -> list[dict]:
    allowed = {arxiv_id for _, text in _strings(sources, "") for arxiv_id in _find_arxiv_ids(text)}
    for source in sources:
        if source.get("type") == "arxiv":
            allowed |= _find_arxiv_ids(f"arXiv:{source.get('id')}")
    return [
        _reason("arxiv_id_not_in_sources", where, f"arXiv 編號不在本週來源中：{arxiv_id}")
        for where, text in texts
        for arxiv_id in sorted(_find_arxiv_ids(text) - allowed)
    ]


def _paper_positions(text: str, papers: list[dict], *, match_titles: bool) -> dict[str, int]:
    """Map each arXiv source mentioned in the text to where it first appears."""
    positions = {}
    for paper in papers:
        arxiv_id = str(paper.get("id") or "").strip()
        match = re.search(rf"(?<!\d){re.escape(arxiv_id)}(?!\d)", text) if arxiv_id else None
        title = str(paper.get("title") or "").strip()
        if match is None and match_titles and title:
            match = re.search(re.escape(title), text, re.IGNORECASE)
        if match is not None:
            positions[arxiv_id or title] = match.start()
    return positions


def _missing_disclaimers(text: str, positions: dict[str, int], pattern: re.Pattern) -> list[str]:
    """Return the papers that have no disclaimer of their own.

    A brief puts the disclaimer either after each paper's link or before it.
    One of the two has to hold for every paper, so an item that repeats the
    disclaimer cannot cover for an item that lacks it.
    """
    papers = sorted(positions, key=positions.__getitem__)
    bounds = [0, *(positions[paper] for paper in papers), len(text)]
    has = [bool(pattern.search(text[start:end])) for start, end in zip(bounds, bounds[1:])]
    after = [paper for index, paper in enumerate(papers) if not has[index + 1]]
    before = [paper for index, paper in enumerate(papers) if not has[index]]
    return min(after, before, key=len)


def _check_disclaimers(translations: dict, sources: list[dict]) -> list[dict]:
    papers = [source for source in sources if source.get("type") == "arxiv"]
    reasons = []
    for language in LANGUAGES:
        translation = translations.get(language)
        sections = translation.get("sections") if isinstance(translation, dict) else None
        if not isinstance(sections, dict):
            continue  # reported by _check_translations
        for section in SECTION_KEYS:
            text = sections.get(section)
            if not isinstance(text, str) or not text.strip():
                continue
            where = f"{language}.sections.{section}"
            is_paper_list = section == "selectedPapers"
            positions = _paper_positions(text, papers, match_titles=is_paper_list)
            if section == "literatureDeepDive" and not positions:
                # A deep dive is about a paper even when it does not link to it.
                if not _NOT_PEER_REVIEWED[language].search(text):
                    reasons.append(_reason(
                        "preprint_disclaimer_missing", where, "精讀缺少「預印本、未經同行審查」說明"
                    ))
            if is_paper_list and papers and not positions:
                reasons.append(_reason(
                    "preprint_disclaimer_missing", where, "找不到任何可對應到來源的 arXiv 論文，無法確認預印本警語"
                ))
            for paper in _missing_disclaimers(text, positions, _NOT_PEER_REVIEWED[language]):
                reasons.append(_reason(
                    "preprint_disclaimer_missing", where, f"arXiv 論文缺少「預印本、未經同行審查」說明：{paper}"
                ))
    return reasons


def _check_translations(translations: dict) -> list[dict]:
    reasons = []
    for language in LANGUAGES:
        translation = translations.get(language)
        if not isinstance(translation, dict):
            reasons.append(_reason("language_missing", language, f"缺少 {language} 版本"))
            continue
        reported = set()
        for field in PLAIN_TEXT_FIELDS:
            text = translation.get(field)
            if not isinstance(text, str):
                continue
            where = f"{language}.{field}"
            try:
                validate_plain_text(where, text)
            except ValueError as error:
                reported.add(str(error))
                reasons.append(_reason("summary_not_plain_text", where, f"{field} 必須是純文字：{error}"))
            else:
                if _find_links(text):
                    reasons.append(_reason("summary_not_plain_text", where, f"{field} 必須是純文字，不得含連結"))
        try:
            validate_translation(language, translation)
        except ValueError as error:
            if str(error) not in reported:
                reasons.append(_reason("translation_incomplete", language, f"內容不完整或過長：{error}"))
        concept = translation.get("conceptOfTheWeek", "present")
        if not isinstance(concept, str) or not concept.strip():
            reasons.append(_reason("translation_incomplete", f"{language}.conceptOfTheWeek", "欄位存在但沒有內容"))
    return reasons


def _find_control_characters(text: str) -> list[tuple[str, str]]:
    """Return each formula that contains control characters, with their codes."""
    found = []
    for match in _CODE_OR_TEX.finditer(_BROKEN_OPENING.sub("\ufffd", text)):
        if match["fence"] or match["ticks"] or match["escaped"]:
            continue
        formula = text[match.start():match.end()]
        is_display = formula.startswith(("$$", "\\["))
        controls = (_CONTROL_IN_DISPLAY if is_display else _CONTROL_IN_INLINE).findall(formula)
        if controls:
            codes = ", ".join(f"U+{ord(control):04X}" for control in dict.fromkeys(controls))
            found.append((json.dumps(formula, ensure_ascii=False), codes))
    return found


def _has_unbalanced_math(text: str) -> bool:
    stray_delimiter = False

    def drop(match: re.Match) -> str:
        nonlocal stray_delimiter
        stray_delimiter |= (match["escaped"] or " ") in "()[]"
        return " "

    rest = _AMOUNT.sub(" ", _CODE_OR_TEX.sub(drop, text))
    return stray_delimiter or "$" in rest


def _check_math(texts: list[tuple[str, str]]) -> list[dict]:
    return [
        _reason("math_unbalanced", where, "公式分隔符沒有成對（$、$$、\\( \\)、\\[ \\]）")
        for where, text in texts
        if _has_unbalanced_math(text)
    ]


def _check_math_characters(texts: list[tuple[str, str]]) -> list[dict]:
    return [
        _reason("math_control_character", where, f"公式含有控制字元（{codes}），可能是反斜線沒有跳脫：{formula}")
        for where, text in texts
        for formula, codes in _find_control_characters(text)
    ]


def _check_critic(qa_report: object) -> list[dict]:
    reasons = []
    for language in CRITIC_LANGUAGES:
        report = qa_report.get(language) if isinstance(qa_report, dict) else None
        where = f"qa_report.{language}"
        if not isinstance(report, dict):
            reasons.append(_reason("critic_missing", where, f"沒有 {language} 的 critic 報告"))
        elif report.get("status") != "pass":
            reasons.append(_reason("critic_not_passed", where, f"critic 狀態不是 pass：{report.get('status')}"))
        elif report.get("unsupported_claims") != []:
            reasons.append(_reason("critic_not_passed", where, "critic 列出沒有來源支持的說法，或報告缺少該欄位"))
    return reasons


def _check_sample(draft: dict, texts: list[tuple[str, str]]) -> list[dict]:
    candidates = [*texts, *_strings(draft.get("title"), "title"), *_strings(draft.get("sources"), "sources")]
    return [
        _reason("sample_content", where, "內容含有 [SAMPLE] 佔位標記")
        for where, text in candidates
        if _SAMPLE.search(unicodedata.normalize("NFKC", html.unescape(text)))
    ]


def _check_week(week_label: object, published_weeks: set[str] | None) -> list[dict]:
    if not isinstance(week_label, str) or not _WEEK_LABEL.fullmatch(week_label):
        return [_reason("invalid_week", "week_label", f"週次格式不正確：{week_label}")]
    if published_weeks is not None and week_label in published_weeks:
        return [_reason("week_already_published", "week_label", f"{week_label} 已有已發布的週報")]
    return []


def _parse_brief(content: object) -> dict | None:
    try:
        brief = json.loads(content) if isinstance(content, str) else None
    except json.JSONDecodeError:
        return None
    if not isinstance(brief, dict) or not isinstance(brief.get("translations"), dict):
        return None
    if brief.get("format") != BRIEF_FORMAT or brief.get("contentType") != "markdown":
        return None
    return brief


def _valid_sources(sources: object) -> bool:
    return isinstance(sources, list) and bool(sources) and all(
        isinstance(source, dict)
        and isinstance(source.get("url"), str)
        and re.match(r"https?://[^/\s]", source["url"], re.IGNORECASE)
        for source in sources
    )


def evaluate_draft(draft: dict, published_weeks: Iterable[str] | None = None) -> dict:
    """Return the gate report for one `news_drafts` row.

    Without `published_weeks` the already-published rule cannot run; the
    report then names it under `skipped` instead of implying it passed.
    """
    weeks = None if published_weeks is None else set(published_weeks)
    reasons = _check_week(draft.get("week_label"), weeks)

    sources = draft.get("sources")
    if not _valid_sources(sources):
        reasons.append(_reason("invalid_sources", "sources", "來源清單是空的，或有來源沒有有效網址"))
        sources = []

    brief = _parse_brief(draft.get("content_md"))
    texts: list[tuple[str, str]] = []
    if brief is None:
        reasons.append(_reason("invalid_brief", "content_md", f"內容不是有效的 {BRIEF_FORMAT} Markdown 週報"))
    else:
        translations = brief["translations"]
        texts = list(_strings(translations, ""))
        reasons += _check_translations(translations)
        reasons += _check_links(texts, sources)
        reasons += _check_dois(texts, sources)
        reasons += _check_arxiv_ids(texts, sources)
        reasons += _check_disclaimers(translations, sources)
        reasons += _check_math(texts)
        reasons += _check_math_characters(texts)
    reasons += _check_sample(draft, texts)
    reasons += _check_critic(draft.get("qa_report"))

    return {
        "result": "hold" if reasons else "pass",
        "weekLabel": draft.get("week_label"),
        "reasons": reasons,
        "skipped": ["week_already_published"] if weeks is None else [],
    }


def parse_published_weeks(raw: str) -> set[str]:
    """Read a JSON array or one label per line; an unknown label is an error."""
    labels = json.loads(raw) if raw.lstrip().startswith("[") else raw.split()
    for label in labels:
        if not isinstance(label, str) or not _WEEK_LABEL.fullmatch(label):
            raise ValueError(f"Invalid week label in the published weeks file: {label!r}")
    return set(labels)


class _ArgumentParser(argparse.ArgumentParser):
    def error(self, message: str) -> None:
        # argparse exits with 2 by default, which here would read as "hold".
        self.print_usage(sys.stderr)
        self.exit(EXIT_ERROR, f"{self.prog}: error: {message}\n")


def main(argv: list[str] | None = None) -> int:
    parser = _ArgumentParser(prog="publish_gate", description="Check whether a weekly news draft may be published.")
    parser.add_argument("draft", type=Path, help="news_drafts row as JSON")
    parser.add_argument("--published-weeks", type=Path, help="JSON array, or one week label per line")
    args = parser.parse_args(argv)

    try:
        draft = json.loads(args.draft.read_text(encoding="utf-8-sig"))
        if not isinstance(draft, dict):
            raise ValueError("The draft file must contain one JSON object")
        weeks = None
        if args.published_weeks is not None:
            weeks = parse_published_weeks(args.published_weeks.read_text(encoding="utf-8-sig"))
        report = evaluate_draft(draft, weeks)
    except (OSError, ValueError) as error:
        print(f"publish_gate: {error}", file=sys.stderr)
        return EXIT_ERROR

    # Windows consoles default to a legacy code page that cannot print this.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return EXIT_PASS if report["result"] == "pass" else EXIT_HOLD


if __name__ == "__main__":
    sys.exit(main())
