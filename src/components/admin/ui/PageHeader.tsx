import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { FOCUS_RING } from "./fieldContext.ts";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  back?: { to: string; label: string };
}

/** The page's h1. AdminShell moves focus to it after a navigation. */
export default function PageHeader({ title, description, back }: PageHeaderProps) {
  return (
    <div className="max-w-prose">
      {back && (
        <Link
          to={back.to}
          className={`mb-4 inline-flex min-h-11 items-center rounded-md text-small font-medium text-text-secondary transition-colors duration-150 hover:text-text-primary md:min-h-0 ${FOCUS_RING}`}
        >
          ← {back.label}
        </Link>
      )}
      <h1 tabIndex={-1} className="text-h3 text-text-primary outline-none">
        {title}
      </h1>
      {description && <p className="mt-2 text-small text-text-secondary">{description}</p>}
    </div>
  );
}
