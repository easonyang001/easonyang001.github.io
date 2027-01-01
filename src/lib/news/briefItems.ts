import type { WeeklyBriefLanguage } from "./weeklyBrief.ts";

export const PREPRINT_LABEL: Record<WeeklyBriefLanguage, string> = {
  "zh-TW": "預印本",
  en: "Preprint",
  fr: "Prépublication",
};

// Link texts that say nothing about where the link goes.
export const GENERIC_LINK_TEXT = /^(閱讀更多|read more|lire plus|lire la suite|en savoir plus)$/i;

/**
 * Names a source from its URL alone: the arXiv id, or the site's host. Google
 * News links hide the original publisher, so they are labelled as Google News.
 */
export function describeSource(href: string): { label: string; isPreprint: boolean } | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  const host = url.hostname.replace(/^www\./, "");
  if (host === "arxiv.org") {
    const id = url.pathname.match(/^\/(?:abs|pdf|html)\/(.+?)(?:\.pdf)?\/?$/)?.[1];
    return { label: id ? `arXiv:${id}` : "arXiv", isPreprint: true };
  }
  return { label: host === "news.google.com" ? "Google News" : host, isPreprint: false };
}

/** The ISO week named in a slug such as "weekly-quantum-news-2026-w33-…", as UTC Monday and Sunday. */
export function weekRangeFromSlug(slug: string): { start: Date; end: Date } | null {
  const match = slug.match(/-(\d{4})-w(\d{2})(?:-|$)/);
  if (!match) return null;
  const week = Number(match[2]);
  if (week < 1 || week > 53) return null;
  // 4 January is always in ISO week 1.
  const start = new Date(Date.UTC(Number(match[1]), 0, 4));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7) + (week - 1) * 7);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return { start, end };
}

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

function setSourceLabel(link: Element, label: string) {
  const arrow = link.ownerDocument.createElement("span");
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = " ↗";
  link.replaceChildren(label, arrow);
  link.classList.add("brief-source");
}

/** True when nothing but whitespace comes before `node` inside `item`. */
function opensItem(item: Element, node: Node): boolean {
  const range = item.ownerDocument.createRange();
  range.setStart(item, 0);
  range.setEndBefore(node);
  return range.toString().trim() === "";
}

function labelItem(item: Element, language: WeeklyBriefLanguage) {
  const doc = item.ownerDocument;

  // Some briefs link the headline itself: keep the headline as text and name
  // the source in a link of its own, like the briefs that end in "read more".
  const first = item.querySelector("a[href]");
  const source = first && describeSource(first.getAttribute("href") ?? "");
  if (first && source && !first.classList.contains("brief-source") && opensItem(item, first)) {
    const line = doc.createElement("p");
    const link = first.cloneNode(false) as Element;
    setSourceLabel(link, source.label);
    line.append(link);
    if (first.closest("strong")) {
      first.replaceWith(...first.childNodes);
    } else {
      const headline = doc.createElement("strong");
      headline.append(...first.childNodes);
      first.replaceWith(headline);
    }
    item.append(line);
  }

  // "<strong>Title</strong><br>text" is a title on its own line.
  const title = item.querySelector("strong");
  if (title && title.nextSibling?.nodeName === "BR" && opensItem(item, title)) {
    title.nextSibling.remove();
    title.classList.add("brief-item-title");
  }

  const isPreprint = [...item.querySelectorAll("a[href]")].some(
    (link) => describeSource(link.getAttribute("href") ?? "")?.isPreprint,
  );
  if (isPreprint) {
    const type = doc.createElement("p");
    type.className = "brief-item-type";
    type.textContent = PREPRINT_LABEL[language];
    item.prepend(type);
  }
}

/** Replaces "read more" link texts with the name of the source. Takes sanitized HTML. */
function labelGenericLinks(root: Element) {
  for (const link of root.querySelectorAll("a[href]")) {
    const source = describeSource(link.getAttribute("href") ?? "");
    if (source && GENERIC_LINK_TEXT.test(link.textContent?.trim() ?? "")) setSourceLabel(link, source.label);
  }
}

/**
 * Marks up the items of a brief section (one per h3, or one per entry of a
 * top-level list) and labels each with what its links say about the source.
 * Takes sanitized HTML and only adds fixed tags, classes and text to it.
 */
export function labelBriefItems(safeHtml: string, language: WeeklyBriefLanguage): string {
  const { body } = parse(safeHtml);
  labelGenericLinks(body);

  const headings = [...body.children].filter((child) => child.tagName === "H3");
  if (headings.length > 0) {
    for (const heading of headings) {
      const item = body.ownerDocument.createElement("div");
      item.className = "brief-item";
      heading.before(item);
      item.append(heading);
      while (item.nextSibling && item.nextSibling.nodeName !== "H3") item.append(item.nextSibling);
      labelItem(item, language);
    }
  } else {
    for (const list of [...body.children].filter((child) => child.tagName === "UL")) {
      list.classList.add("brief-items");
      for (const item of list.children) {
        item.classList.add("brief-item");
        labelItem(item, language);
      }
    }
  }
  return body.innerHTML;
}

/** Splits an early, single-language brief at its h3 headings. Takes sanitized HTML. */
export function splitAtHeadings(safeHtml: string): { intro: string; sections: Array<{ label: string; html: string }> } {
  const { body } = parse(safeHtml);
  const sections: Array<{ label: string; html: string }> = [];
  let intro = "";
  for (const node of body.childNodes) {
    const html = node instanceof Element ? node.outerHTML : (node.textContent ?? "");
    const current = sections[sections.length - 1];
    if (node.nodeName === "H3") sections.push({ label: node.textContent?.trim() ?? "", html: "" });
    else if (current) current.html += html;
    else intro += html;
  }
  return { intro, sections };
}
