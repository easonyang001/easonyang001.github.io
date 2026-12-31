import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import { listNewsDrafts, type NewsDraftSummary } from "../../lib/admin/newsDrafts.ts";
import { useAdminSession } from "./adminSession.ts";
import { NEWS_DRAFT_STATUS_CLASS } from "./newsDraftStatus.ts";

export default function NewsDraftsListPage() {
  const { token } = useAdminSession();
  const [drafts, setDrafts] = useState<NewsDraftSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setDrafts(await listNewsDrafts(token));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <PageHeader title="新聞草稿" description="每週自動產生的草稿，核准後會開啟 Pull Request。" />

      <div className="mt-8 max-w-2xl">
        {loading && <p className="text-small text-text-secondary">Loading…</p>}
        {loadError && <p className="text-small text-text-secondary">Error: {loadError}</p>}

        {drafts && (
          <ul className="divide-y divide-border border-t border-border">
            {drafts.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-body text-text-primary">{item.title}</p>
                  <p className="font-mono text-mono-label uppercase text-text-muted">
                    {item.week_label} · <span className={NEWS_DRAFT_STATUS_CLASS[item.status]}>{item.status}</span>
                  </p>
                </div>
                <Link
                  to={item.id}
                  className="shrink-0 text-small font-medium text-accent transition-colors duration-150 hover:text-accent-hover"
                >
                  Review
                </Link>
              </li>
            ))}
            {drafts.length === 0 && <p className="py-4 text-small text-text-secondary">No drafts yet.</p>}
          </ul>
        )}
      </div>
    </>
  );
}
