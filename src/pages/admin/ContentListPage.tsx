import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ConfirmDialog from "../../components/admin/ui/ConfirmDialog.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import { archiveDraft, deleteDraft, listDrafts, publishDraft, type DraftSummary } from "../../lib/admin/content.ts";
import { CONTENT_TYPES, type ContentTypeConfig } from "../../lib/admin/contentFields.ts";
import { useAdminSession } from "./adminSession.ts";
import AdminNotFoundPage from "./AdminNotFoundPage.tsx";

const STATUS_LABEL_CLASS: Record<string, string> = {
  draft: "text-text-muted",
  published: "text-accent",
  archived: "text-text-muted",
};

export default function ContentListPage() {
  const { type } = useParams();
  const config = CONTENT_TYPES.find((c) => c.key === type);
  return config ? <ContentList config={config} /> : <AdminNotFoundPage />;
}

function ContentList({ config }: { config: ContentTypeConfig }) {
  const { token } = useAdminSession();
  const [drafts, setDrafts] = useState<DraftSummary[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishResult, setPublishResult] = useState<{ prUrl: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DraftSummary | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setDrafts(await listDrafts(token, config.key));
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

  const handlePublish = async (id: string) => {
    setPublishingId(id);
    setActionError(null);
    setPublishResult(null);
    try {
      const result = await publishDraft(token, config.key, id);
      setPublishResult(result);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setPublishingId(null);
    }
  };

  const handleArchive = async (id: string) => {
    setActionError(null);
    try {
      await archiveDraft(token, config.key, id);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = async (id: string) => {
    setPendingDelete(null);
    setActionError(null);
    try {
      await deleteDraft(token, config.key, id);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <PageHeader title={config.label} description="發布會開啟 Pull Request，不會直接寫入 main。" />

      <div className="mt-8 max-w-2xl">
        <Link
          to="new"
          className="inline-block rounded-md bg-accent-strong px-4 py-2 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85"
        >
          Add New
        </Link>

        {loading && <p className="mt-6 text-small text-text-secondary">Loading…</p>}
        {loadError && <p className="mt-6 text-small text-text-secondary">Error: {loadError}</p>}
        {actionError && <p className="mt-6 text-small text-text-secondary">Error: {actionError}</p>}
        {publishResult && (
          <p className="mt-6 text-small text-text-secondary">
            Opened{" "}
            <a
              href={publishResult.prUrl}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-accent hover:text-accent-hover"
            >
              pull request
            </a>{" "}
            — review and merge on GitHub.
          </p>
        )}

        {drafts && (
          <ul className="mt-8 divide-y divide-border border-t border-border">
            {drafts.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-body text-text-primary">{String(item[config.titleKey] ?? item[config.idKey])}</p>
                  <p className="font-mono text-mono-label uppercase text-text-muted">
                    {String(item[config.idKey])} ·{" "}
                    <span className={STATUS_LABEL_CLASS[item.status]}>{item.status}</span>
                  </p>
                </div>
                <div className="flex shrink-0 gap-3">
                  <Link
                    to={item.id}
                    className="text-small font-medium text-accent transition-colors duration-150 hover:text-accent-hover"
                  >
                    Edit
                  </Link>
                  {item.status !== "published" && (
                    <button
                      onClick={() => void handlePublish(item.id)}
                      disabled={publishingId === item.id}
                      className="text-small font-medium text-text-secondary transition-colors duration-150 hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {publishingId === item.id ? "Publishing…" : "Publish"}
                    </button>
                  )}
                  {item.status !== "archived" && (
                    <button
                      onClick={() => void handleArchive(item.id)}
                      className="text-small font-medium text-text-secondary transition-colors duration-150 hover:text-text-primary"
                    >
                      Archive
                    </button>
                  )}
                  {item.status === "draft" && (
                    <button
                      onClick={() => setPendingDelete(item)}
                      className="text-small font-medium text-text-secondary transition-colors duration-150 hover:text-text-primary"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
            {drafts.length === 0 && <p className="py-4 text-small text-text-secondary">No entries yet.</p>}
          </ul>
        )}
      </div>

      {pendingDelete && (
        <ConfirmDialog
          title="刪除這份草稿？"
          description={`「${String(pendingDelete[config.titleKey] ?? pendingDelete[config.idKey])}」刪除後無法復原。`}
          confirmLabel="刪除"
          destructive
          onConfirm={() => void handleDelete(pendingDelete.id)}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </>
  );
}
