// KaTeX is loaded on demand: nothing here may import it statically, or every
// news article would pay for it.
//
// Runs on the DOM *after* sanitizeRichText: KaTeX's own markup is not in the
// sanitizer's allow-list, and the allow-list must not be widened for it.

export interface MathSegment {
  type: "text" | "inline" | "display";
  /** Plain text, or TeX without its delimiters. */
  value: string;
  /** The segment exactly as written, delimiters included. */
  raw: string;
}

// Same rules as the converter in server/src/weeklyBrief.ts (keep them in step),
// written without lookbehind, which older Safari cannot parse. No formula may
// cross a blank line. "$…$" also has to hug its content and stand apart from
// letters and digits, so "$5 million to $3 billion" and "US$5" stay text.
const CHAR = String.raw`(?:\\[^\n]|\\\n|(?!\n[ \t\r]*\n)[^$\\])`;
const ANY = String.raw`(?:(?!\n[ \t\r]*\n)[\s\S])`;
const MATH_PATTERN = new RegExp(
  [
    String.raw`\$\$(${CHAR}+?)\$\$`,
    String.raw`\\\[(${ANY}+?)\\\]`,
    String.raw`\\\((${ANY}+?)\\\)`,
    // Consumed without a capture: a "$" that cannot open a formula, and
    // backslash escapes such as "\$".
    String.raw`\w\$(?!\$)|\$\$|\\[\s\S]`,
    String.raw`\$(?!\s)(${CHAR}*?(?:\\[^\n]|[^$\\\s]))\$(?![\w$])`,
  ].join("|"),
  "g",
);

const SKIP_SELECTOR = "code, pre, a, .katex";

export function splitMath(text: string): MathSegment[] {
  const segments: MathSegment[] = [];
  let end = 0;
  const pushText = (raw: string) => {
    if (raw) segments.push({ type: "text", value: raw, raw });
  };

  for (const match of text.matchAll(MATH_PATTERN)) {
    const [raw, dollars, brackets, parens, dollar] = match;
    const display = dollars ?? brackets;
    const tex = display ?? parens ?? dollar;
    if (tex === undefined) continue;
    pushText(text.slice(end, match.index));
    segments.push({
      type: display === undefined ? "inline" : "display",
      value: tex.trim(),
      raw,
    });
    end = match.index + raw.length;
  }
  pushText(text.slice(end));
  return segments;
}

function findMathNodes(root: HTMLElement): Array<{ node: Text; segments: MathSegment[] }> {
  const found: Array<{ node: Text; segments: MathSegment[] }> = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.parentElement?.closest(SKIP_SELECTOR)) continue;
    const segments = splitMath(node.data);
    if (segments.some((segment) => segment.type !== "text")) found.push({ node, segments });
  }
  return found;
}

async function loadKatex() {
  const [{ default: katex }] = await Promise.all([import("katex"), import("katex/dist/katex.min.css")]);
  return katex;
}

/**
 * Replace the TeX in `root`'s text with rendered formulas. Does not download
 * KaTeX when there is none. Safe to call again on the same element.
 */
export async function renderMath(root: HTMLElement, signal?: AbortSignal): Promise<void> {
  if (findMathNodes(root).length === 0) return;
  const katex = await loadKatex();
  if (signal?.aborted) return;

  // Look again: the content may have changed while KaTeX was loading.
  for (const { node, segments } of findMathNodes(root)) {
    node.replaceWith(
      ...segments.map((segment) => {
        if (segment.type === "text") return segment.raw;
        const displayMode = segment.type === "display";
        const span = document.createElement("span");
        katex.render(segment.value, span, { displayMode, throwOnError: false, trust: false });
        // TeX that does not parse stays as the author wrote it.
        return span.querySelector(".katex-error") ? segment.raw : span;
      }),
    );
  }
}
