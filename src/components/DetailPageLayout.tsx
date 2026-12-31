import type { ReactNode } from "react";
import { useSeo } from "../lib/seo/useSeo.ts";

interface MetaItem {
  label: string;
  value: string;
}

interface DetailPageLayoutProps {
  eyebrow?: string;
  title: string;
  description?: string;
  meta?: MetaItem[];
  children?: ReactNode;
  /** Canonical path for this page, e.g. `/research/${slug}`. */
  path: string;
}

export default function DetailPageLayout({ eyebrow, title, description, meta = [], children, path }: DetailPageLayoutProps) {
  useSeo({ title, description, path });

  return (
    <section className="section-container section-container--page border-t border-border">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-8">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1 className={`${eyebrow ? "mt-4" : ""} text-h2 text-text-primary`}>{title}</h1>
          {children && <div className="mt-8 max-w-prose">{children}</div>}
        </div>

        {meta.length > 0 && (
          <div className="lg:col-span-4">
            <div className="space-y-4 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:border-border lg:pl-8 lg:pt-0">
              {meta.map((item) => (
                <div key={item.label}>
                  <p className="font-mono text-mono-label uppercase text-text-secondary">{item.label}</p>
                  <p className="mt-1 text-small text-text-primary">{item.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
