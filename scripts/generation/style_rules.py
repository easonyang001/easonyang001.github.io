"""Writing rules shared by every generator prompt (prompt.py, teacher.py, concept.py).

Kept in one place so the prompts cannot drift apart. The site renders the
delimiters below with KaTeX, which is why a bare $ can never mean money.
Pass this in as a str.format *value*, not as part of a template: the TeX
braces would otherwise be read as format fields.
"""

MATH_AND_CURRENCY_RULES = r"""MATH AND CURRENCY (applies to Markdown body text only; plain-text fields such as summary and deepDiveSummary contain no math at all)
- Inline math: $...$ with no space just inside the delimiters, e.g. $x_i \geq 2$. Display math: $$...$$ in its own paragraph. Use no other delimiters, and never put math in backticks or code blocks.
- Never escape underscores inside math: write $x_i$, not $x\_i$.
- Explain each formula in words right after it. Use only formulas the supplied content supports, or standard textbook definitions.
- The $ character is reserved for math. Write money with the currency code, e.g. "USD 5 million", never "$5 million".
- The response is JSON, so double every TeX backslash inside a string value: \\geq in the JSON becomes \geq in the article."""
