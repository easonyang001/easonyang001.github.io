import type { ReactNode } from "react";
import { useSeo } from "../lib/seo/useSeo.ts";

interface ListPageLayoutProps {
  eyebrow?: string;
  title: string;
  description?: string;
  filters?: ReactNode;
  resultCount?: number;
  resultCountClassName?: string;
  children: ReactNode;
  /** Canonical path for this page, e.g. "/research". */
  path: string;
}

export default function ListPageLayout({
  eyebrow,
  title,
  description,
  filters,
  resultCount,
  resultCountClassName,
  children,
  path,
}: ListPageLayoutProps) {
  useSeo({ title, description, path });

  return (
    <section className="section-container section-container--page border-t border-border">
      <div className="grid grid-cols-1 gap-x-6 gap-y-10 lg:grid-cols-12">
        <div className="lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1 className={`${eyebrow ? "mt-4" : ""} text-h2 md:text-h2-lg text-text-primary`}>{title}</h1>
          {description && <p className="mt-4 text-body-lg text-text-secondary">{description}</p>}
          {filters && <div className="mt-8">{filters}</div>}
        </div>

        <div className="lg:col-span-7 lg:col-start-6">
          {typeof resultCount === "number" && (
            <p className={`mb-6 ${resultCountClassName ?? "font-mono text-mono-label uppercase text-text-secondary"}`}>
              {resultCount} {resultCount === 1 ? "Result" : "Results"}
            </p>
          )}
          {children}
        </div>
      </div>
    </section>
  );
}
