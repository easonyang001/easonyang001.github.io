import { Link, useLocation } from "react-router-dom";
import { useSeo } from "../lib/seo/useSeo.ts";

export default function NotFoundPage() {
  const { pathname } = useLocation();
  useSeo({ title: "Page not found", path: pathname });

  return (
    <section className="section-container section-container--page">
      <div className="max-w-prose">
        <p className="font-mono text-mono-label uppercase text-text-secondary">404</p>
        <h1 className="mt-4 text-h2 text-text-primary">Page not found</h1>
        <p className="mt-4 text-body-lg text-text-secondary">
          The page you're looking for doesn't exist or has moved.
        </p>
        <Link
          to="/"
          className="mt-8 inline-block rounded-md bg-accent-strong px-8 py-3 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85"
        >
          Back to Home
        </Link>
      </div>
    </section>
  );
}
