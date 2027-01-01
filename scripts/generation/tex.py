"""Formulas in model output: where they are, and repairing their backslashes.

A model often writes "\\text" in its JSON where it should write "\\\\text".
json.loads then reads "\\t" as a TAB and the formula is lost, so the repair
has to run on the raw response, before parsing.
"""

from __future__ import annotations

import json
import re

# Same rules as CODE / TEX in server/src/weeklyBrief.ts, which decides what
# the site treats as a formula. Keep the two in step.
CODE_OR_TEX = re.compile(
    r"^[ \t]*(?P<fence>`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*(?P=fence)[`~]*[ \t\r]*$|\Z)"
    r"|(?<!`)(?P<ticks>`+)(?!`)(?:(?!\n[ \t\r]*\n)[\s\S])+?(?<!`)(?P=ticks)(?!`)"
    r"|\$\$(?:\\.|(?!\n[ \t\r]*\n)[^$\\]|\\\n)+?\$\$"
    r"|\\\[(?:(?!\n[ \t\r]*\n)[\s\S])+?\\\]"
    r"|\\\((?:(?!\n[ \t\r]*\n)[\s\S])+?\\\)"
    r"|(?<![A-Za-z0-9_$])\$(?![\s$])(?:\\.|(?!\n[ \t\r]*\n)[^$\\])+?(?<!\s)\$(?![A-Za-z0-9_$])"
    r"|\\(?P<escaped>[^\n])",
    re.MULTILINE,
)

# TeX commands that begin with a valid JSON escape (\b \f \n \r \t). Only
# these are ambiguous: "\nE" in display math is a line break before "E". An
# unlisted command is left alone, and publish_gate.py holds the draft. "\ni"
# is left out because a line break before an index "i" is likelier.
_AMBIGUOUS_COMMANDS = frozenset(
    """
    backslash bar barwedge bcancel because begin beta beth between bf bfseries big bigcap bigcirc
    bigcup bigg biggl biggm biggr bigl bigm bigodot bigoplus bigotimes bigr bigsqcup bigstar
    bigtriangledown bigtriangleup biguplus bigvee bigwedge binom blacklozenge blacksquare
    blacktriangle bm bmod bold boldsymbol bot bowtie boxdot boxed boxminus boxplus boxtimes bra
    braket breve bullet bumpeq
    fallingdotseq fbox flat footnotesize forall frac frak frown
    nRightarrow nLeftarrow nLeftrightarrow nVDash nVdash nabla natural ncong ne nearrow neg neq
    newline nexists ngeq ngtr nleftarrow nleftrightarrow nleq nless nmid nobreak nolimits nonumber
    normalsize not notag notin nparallel nprec npreceq nrightarrow nsim nsubseteq nsucc nsucceq
    nsupseteq nu nvDash nvdash nwarrow
    raisebox rangle rbrace rbrack rceil rfloor rgroup rho right rightarrow rightarrowtail
    rightharpoondown rightharpoonup rightleftarrows rightleftharpoons rightrightarrows
    rightsquigarrow risingdotseq rm rmoustache rtimes rule rvert rVert
    tag tan tanh tau tbinom text textbf textcolor textit textmd textnormal textrm textsf textsl
    textstyle texttt textup tfrac therefore theta thetasym thickapprox thicksim thickspace
    thinspace tilde times tiny to top triangle triangledown triangleleft trianglelefteq
    triangleq triangleright trianglerighteq tt twoheadleftarrow twoheadrightarrow
    """.split()
)
_JSON_STRING = re.compile(r'"((?:[^"\\]|\\.)*)"', re.DOTALL)
_JSON_PIECE = re.compile(r"\\u[0-9a-fA-F]{4}|\\.|[^\\]", re.DOTALL)
_JSON_ESCAPES = {'"': '"', "\\": "\\", "/": "/", "b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t"}
_COMMAND_NAME = re.compile(r"[A-Za-z]+")


def _is_command(body: str, start: int) -> bool:
    """Whether the lone backslash before body[start] begins a TeX command."""
    if body[start] not in _JSON_ESCAPES:
        return True  # invalid in JSON, so it can only be a TeX backslash
    name = _COMMAND_NAME.match(body, start)
    if name is None or name[0] not in _AMBIGUOUS_COMMANDS:
        return False
    # Nothing is raised to "not equal": this is a line break before e^x.
    return not (name[0] == "ne" and body[name.end():name.end() + 1] in ("^", "_"))


def _is_line_break(view: str, formula: re.Match, index: int) -> bool:
    r"""Whether "\nu" here is a line break before "u", not the letter nu.

    True after a TeX row break, and when a display formula is laid out with
    its delimiters on their own lines.
    """
    before = view[formula.start():index]
    if before.endswith("\\\\"):
        return True
    return before in ("$$", "\\[") and re.search(r"\n[ \t]*(?:\$\$|\\\])\Z", formula[0]) is not None


def _repair_string(literal: re.Match) -> str:
    body = literal[1]
    pieces: list[str] = []
    view: list[str] = []  # the one character each piece stands for
    lone: set[int] = set()  # pieces that are an unescaped TeX backslash
    position = 0
    while position < len(body):
        piece = _JSON_PIECE.match(body, position)[0]
        if len(piece) == 2 and _is_command(body, position + 1):
            lone.add(len(pieces))
            piece = character = "\\"
        elif len(piece) == 2:
            character = _JSON_ESCAPES[piece[1]]
        elif len(piece) == 6:
            character = chr(int(piece[2:], 16))
        else:
            character = piece
        pieces.append(piece)
        view.append(character)
        position += len(piece)
    if not lone:
        return literal[0]

    text = "".join(view)
    for match in CODE_OR_TEX.finditer(text):
        if match["fence"] or match["ticks"] or match["escaped"]:
            continue
        for index in lone.intersection(range(match.start(), match.end())):
            if text[index + 1] == "n" and _is_line_break(text, match, index):
                continue
            pieces[index] = "\\\\"
    return f'"{"".join(pieces)}"'


def repair_tex_backslashes(raw: str) -> str:
    """Escape lone TeX backslashes inside formulas in raw JSON text.

    Backslashes outside formulas, inside code, and already escaped ones stay
    as they are.
    """
    return _JSON_STRING.sub(_repair_string, raw)


def loads_model_json(text: str) -> object:
    """json.loads for model output, with its formulas repaired first."""
    return json.loads(repair_tex_backslashes(text))
