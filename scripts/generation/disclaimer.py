"""Add the preprint disclaimer to a deep dive whose writer left it out.

The prompts ask for it, but a model can still omit it, and publish_gate.py
then holds the whole issue. The gate keeps checking; this only supplies the
fixed sentence, worded to match its NOT_PEER_REVIEWED patterns.
"""

from __future__ import annotations

import re

from scripts.processing.publish_gate import NOT_PEER_REVIEWED

PREPRINT_DISCLAIMERS = {
    "zh-TW": "本文討論的是 arXiv 預印本，尚未經過同行審查。",
    "en": "This discusses an arXiv preprint that has not been peer reviewed.",
    "fr": "Il s'agit d'une prépublication arXiv non encore évaluée par les pairs.",
}

_LEADING_HEADINGS = re.compile(r"\s*(?:#{1,6}[ \t][^\n]*(?:\n\s*|\Z))*")
# A list, quote, table, code block or display formula cannot follow a
# sentence on the same line.
_BLOCK_START = re.compile(r"[-*+][ \t]|\d+[.)][ \t]|[>|<]|`{3}|~{3}|\$\$|\\\[")


def add_preprint_disclaimer(text: str, language: str) -> str:
    """Return the deep dive with a disclaimer at the start of its first section.

    Text that already has one, in any wording the gate accepts, is unchanged.
    """
    if NOT_PEER_REVIEWED[language].search(text):
        return text
    start = _LEADING_HEADINGS.match(text).end()
    heading, body = text[:start], text[start:]
    if heading.strip() and not heading.endswith("\n"):
        heading = f"{heading.rstrip()}\n\n"
    # Joining the first paragraph keeps it the one critic.py compares with
    # deepDiveSummary; a paragraph of its own would hide a copied summary.
    if not body or _BLOCK_START.match(body):
        separator = "\n\n" if body else ""
    else:
        separator = "" if language == "zh-TW" else " "
    return f"{heading}{PREPRINT_DISCLAIMERS[language]}{separator}{body}"
