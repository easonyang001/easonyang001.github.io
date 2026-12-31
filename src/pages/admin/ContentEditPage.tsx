import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ImageUpload from "../../components/admin/ImageUpload.tsx";
import TagInput from "../../components/admin/TagInput.tsx";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import { createDraft, getDraft, updateDraft } from "../../lib/admin/content.ts";
import { CONTENT_TYPES, type ContentTypeConfig } from "../../lib/admin/contentFields.ts";
import { useAdminSession } from "./adminSession.ts";
import AdminNotFoundPage from "./AdminNotFoundPage.tsx";

// The editor is most of the admin bundle and only this page needs it.
const RichTextEditor = lazy(() => import("../../components/admin/RichTextEditor.tsx"));

/** Normalizes free typing into the ^[a-z0-9-]+$ shape the backend requires. */
function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

/** Serves both `content/:type/new` (no id) and `content/:type/:id`. */
export default function ContentEditPage() {
  const { type, id } = useParams();
  const config = CONTENT_TYPES.find((c) => c.key === type);
  return config ? <ContentEdit config={config} id={id} /> : <AdminNotFoundPage />;
}

function ContentEdit({ config, id }: { config: ContentTypeConfig; id?: string }) {
  const { token } = useAdminSession();
  const navigate = useNavigate();
  const [formValues, setFormValues] = useState<Record<string, unknown> | null>(() => (id ? null : config.emptyItem()));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let current = true;
    getDraft(token, config.key, id).then(
      (draft) => current && setFormValues(draft),
      (err) => current && setLoadError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      current = false;
    };
    // Not keyed on token: loading again after a re-login would overwrite unsaved edits.
  }, [config.key, id]);

  const listPath = `/admin/content/${config.key}`;
  const backToList = () => navigate(listPath);

  const saveForm = async () => {
    if (!formValues) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (id) {
        await updateDraft(token, config.key, id, formValues);
      } else {
        await createDraft(token, config.key, formValues);
      }
      backToList();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title={`${id ? "編輯" : "新增"} ${config.label}`}
        back={{ to: listPath, label: `返回 ${config.label} 列表` }}
      />

      {loadError && (
        <div className="mt-8 max-w-2xl">
          <InlineAlert title="無法開啟這筆內容">{loadError}</InlineAlert>
        </div>
      )}
      {!formValues && !loadError && <p className="mt-8 text-small text-text-secondary">載入中…</p>}

      {formValues && (
        <div className="surface-card mt-8 max-w-2xl space-y-5 p-8">
          {config.fields.map((field) => (
            <div key={field.key}>
              <label className="mb-1 block text-small text-text-secondary">
                {field.label}
                {field.required && " *"}
              </label>

              {field.kind === "richtext" ? (
                <Suspense fallback={<p className="text-small text-text-secondary">載入編輯器…</p>}>
                  <RichTextEditor
                    value={String(formValues[field.key] ?? "")}
                    onChange={(html) => setFormValues({ ...formValues, [field.key]: html })}
                    token={token}
                    imageType={field.imageType!}
                  />
                </Suspense>
              ) : field.kind === "image" ? (
                <ImageUpload
                  type={field.imageType!}
                  token={token}
                  currentUrl={(formValues[field.key] as string | null) ?? undefined}
                  onUpload={(url, path) =>
                    setFormValues({ ...formValues, [field.key]: url, ...(field.pathKey ? { [field.pathKey]: path } : {}) })
                  }
                  onDelete={() =>
                    setFormValues({ ...formValues, [field.key]: null, ...(field.pathKey ? { [field.pathKey]: null } : {}) })
                  }
                />
              ) : field.kind === "tags" ? (
                <TagInput
                  value={(formValues[field.key] as string[]) ?? []}
                  onChange={(tags) => setFormValues({ ...formValues, [field.key]: tags })}
                />
              ) : field.kind === "select" ? (
                <select
                  value={String(formValues[field.key] ?? "")}
                  onChange={(e) => setFormValues({ ...formValues, [field.key]: e.target.value })}
                  className="w-full rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
                >
                  {(field.options ?? []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : field.kind === "textarea" ? (
                <textarea
                  rows={4}
                  value={String(formValues[field.key] ?? "")}
                  onChange={(e) => setFormValues({ ...formValues, [field.key]: e.target.value })}
                  className="w-full rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
                />
              ) : field.kind === "code" ? (
                <textarea
                  rows={6}
                  value={String(formValues[field.key] ?? "")}
                  onChange={(e) => setFormValues({ ...formValues, [field.key]: e.target.value })}
                  className="w-full rounded-md border border-border bg-surface px-4 py-2 font-mono text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
                />
              ) : field.kind === "number" ? (
                <input
                  type="number"
                  value={String(formValues[field.key] ?? "")}
                  onChange={(e) => setFormValues({ ...formValues, [field.key]: e.target.value === "" ? null : Number(e.target.value) })}
                  className="w-full rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
                />
              ) : field.kind === "date" ? (
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="YYYY-MM-DD"
                  pattern="\d{4}-\d{2}-\d{2}"
                  value={String(formValues[field.key] ?? "")}
                  onChange={(e) => setFormValues({ ...formValues, [field.key]: e.target.value })}
                  className="w-full rounded-md border border-border bg-surface px-4 py-2 font-mono text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50"
                />
              ) : (
                <input
                  type="text"
                  // Changing the slug of an existing item would break its public URL.
                  readOnly={Boolean(id) && field.slugify}
                  value={String(formValues[field.key] ?? "")}
                  onChange={(e) =>
                    setFormValues({
                      ...formValues,
                      [field.key]: field.slugify ? slugify(e.target.value) : e.target.value,
                    })
                  }
                  className="w-full rounded-md border border-border bg-surface px-4 py-2 text-small text-text-primary outline-none transition-colors duration-150 focus:border-accent focus:ring-2 focus:ring-accent/50 read-only:text-text-secondary"
                />
              )}
            </div>
          ))}

          {saveError && <p className="text-small text-text-secondary">Error: {saveError}</p>}

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => void saveForm()}
              disabled={saving}
              className="rounded-md bg-accent-strong px-4 py-2 text-small font-medium text-text-primary transition-colors duration-150 hover:bg-accent-strong/85 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? "Saving…" : "Save Draft"}
            </button>
            <button
              onClick={backToList}
              className="rounded-md border border-border px-4 py-2 text-small font-medium text-text-secondary transition-colors duration-150 hover:border-border-strong hover:text-text-primary"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  );
}
