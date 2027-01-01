import { describeSource, GENERIC_LINK_TEXT } from "./briefItems.ts";

export interface DeepDivePaper {
  titleHtml: string;
  source: { href: string; label: string; isPreprint: boolean } | null;
  /** "研究問題：…" lines, in the order of the article. Empty when the text has none. */
  points: Array<{ label: string; html: string }>;
  /** The whole text, when it is not split into points. */
  bodyHtml: string;
}

const LABEL = /^\s*([^：:。，\s][^：:。，]{0,11})[：:]\s*/;

function innerHtml(nodes: Node[]): string {
  const holder = document.createElement("div");
  holder.append(...nodes.map((node) => node.cloneNode(true)));
  return holder.innerHTML.trim();
}

const isBlank = (node: Node) => node.nodeName !== "IMG" && node.textContent?.trim() === "";

/** The lines of a list, or of one paragraph broken with <br>. */
function linesOf(nodes: Node[]): Node[][] {
  const content = nodes.filter((node) => !isBlank(node));
  if (content.length === 1 && content[0].nodeName === "UL") {
    return [...(content[0] as Element).children].map((item) => [...item.childNodes]);
  }
  const lines: Node[][] = [[]];
  for (const node of nodes) {
    if (node.nodeName === "BR") lines.push([]);
    else lines[lines.length - 1].push(node);
  }
  return lines.filter((line) => !line.every(isBlank));
}

/** Only text whose every line names its own field is split, so no label is ever guessed. */
function readPoints(nodes: Node[]): DeepDivePaper["points"] {
  const points = linesOf(nodes).map((line) => {
    const first = line[0];
    const label = first?.nodeType === Node.TEXT_NODE ? first.textContent?.match(LABEL) : null;
    if (!label) return null;
    const html = innerHtml(line);
    return { label: label[1].trim(), html: html.replace(LABEL, "") };
  });
  const found = points.filter((point) => point !== null);
  return found.length > 1 && found.length === points.length ? found : [];
}

/** Moves the paper's "read more" link out of the text, to be shown under the title. */
function takeSource(nodes: Node[]): DeepDivePaper["source"] {
  const links = nodes.flatMap((node) => (node instanceof Element ? [...node.querySelectorAll("a[href]")] : []));
  for (const link of links) {
    const href = link.getAttribute("href") ?? "";
    const source = describeSource(href);
    if (!source || !GENERIC_LINK_TEXT.test(link.textContent?.trim() ?? "")) continue;
    link.remove();
    return { href, ...source };
  }
  return null;
}

function readPaper(title: Element, nodes: Node[]): DeepDivePaper {
  const source = takeSource(nodes);
  const points = readPoints(nodes);
  return { titleHtml: title.innerHTML.trim(), source, points, bodyHtml: points.length > 0 ? "" : innerHtml(nodes) };
}

/**
 * Reads the papers of a deep dive: one per h3, or one per "<strong>title</strong><br>…"
 * entry of a list. Returns null for any other shape, so the caller can show the
 * article as it is instead of losing part of it. Takes sanitized HTML.
 */
export function readDeepDivePapers(safeHtml: string): DeepDivePaper[] | null {
  const { body } = new DOMParser().parseFromString(safeHtml, "text/html");
  const blocks = [...body.childNodes].filter((node) => !isBlank(node));
  if (blocks.length === 0) return null;

  if (blocks[0].nodeName === "H3") {
    const papers: Array<{ title: Element; nodes: Node[] }> = [];
    for (const block of blocks) {
      if (block.nodeName === "H3") papers.push({ title: block as Element, nodes: [] });
      else papers[papers.length - 1].nodes.push(block);
    }
    return papers.map(({ title, nodes }) => readPaper(title, nodes));
  }

  const papers: DeepDivePaper[] = [];
  for (const list of blocks) {
    if (list.nodeName !== "UL") return null;
    for (const item of (list as Element).children) {
      const content = [...item.childNodes].filter((node) => !isBlank(node));
      const line = content.length === 1 && content[0].nodeName === "P" ? content[0] : item;
      const [title, lineBreak, ...rest] = [...line.childNodes].filter((node) => node.nodeName === "BR" || !isBlank(node));
      if (title?.nodeName !== "STRONG" || lineBreak?.nodeName !== "BR") return null;
      papers.push(readPaper(title as Element, rest));
    }
  }
  return papers;
}
