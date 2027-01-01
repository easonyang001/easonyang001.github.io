import { useEffect, useMemo, useRef } from "react";
import { labelBriefItems } from "../../lib/news/briefItems.ts";
import { renderMath } from "../../lib/news/renderMath.ts";
import type { WeeklyBriefLanguage } from "../../lib/news/weeklyBrief.ts";
import { sanitizeRichText } from "../../lib/sanitize.ts";

export const RICH_TEXT_CLASS =
  "max-w-prose text-body leading-relaxed text-text-secondary [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:border-l-2 [&_blockquote]:border-accent [&_blockquote]:pl-4 [&_h2]:mt-8 [&_h2]:text-h3 [&_h2]:text-text-primary [&_h3]:mt-7 [&_h3]:text-h4 [&_h3]:text-text-primary [&_h4]:mt-6 [&_h4]:font-medium [&_h4]:text-text-primary [&_li+li]:mt-2 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_p+p]:mt-4 [&_table]:my-4 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:border [&_th]:border-border [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:align-top [&_th]:font-medium [&_th]:text-text-primary [&_thead]:text-text-primary [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6";

// The only place news article HTML reaches the DOM: sanitized first, then formulas
// are rendered on the result (KaTeX loads only if there are any). React resets
// the element's HTML when `html` changes, so rendering again is always safe.
// `briefLanguage` marks the HTML as items of a weekly brief in that language.
export default function RichText({
  html,
  briefLanguage,
  as: Tag = "div",
  className = `mt-5 ${RICH_TEXT_CLASS}`,
}: {
  html: string;
  briefLanguage?: WeeklyBriefLanguage;
  as?: "div" | "span";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const safeHtml = useMemo(() => {
    const sanitized = sanitizeRichText(html);
    return briefLanguage ? labelBriefItems(sanitized, briefLanguage) : sanitized;
  }, [html, briefLanguage]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const controller = new AbortController();
    // data-math is what scripts/prerender.mjs waits for before capturing.
    const settle = (state: "done" | "none" | "error") => {
      if (!controller.signal.aborted) root.dataset.math = state;
    };
    root.dataset.math = "pending";
    renderMath(root, controller.signal).then(
      () => settle(root.querySelector(".katex") ? "done" : "none"),
      // If KaTeX fails to load, the article stays readable with its TeX source.
      () => settle("error"),
    );
    return () => controller.abort();
  }, [safeHtml]);

  return <Tag ref={ref} className={className} dangerouslySetInnerHTML={{ __html: safeHtml }} />;
}
