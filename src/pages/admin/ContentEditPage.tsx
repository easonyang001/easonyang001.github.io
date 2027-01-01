import { useEffect, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useParams } from "react-router-dom";
import ContentForm, { contentFieldId } from "../../components/admin/ContentForm.tsx";
import Button from "../../components/admin/ui/Button.tsx";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import { AdminApiError } from "../../lib/admin/apiClient.ts";
import { createDraft, getDraft, updateDraft } from "../../lib/admin/content.ts";
import { CONTENT_TYPES, type ContentTypeConfig } from "../../lib/admin/contentFields.ts";
import { validateContent, type FieldErrors } from "../../lib/admin/validation.ts";
import { useAdminSession } from "./adminSession.ts";
import AdminNotFoundPage from "./AdminNotFoundPage.tsx";

/** Serves both `content/:type/new` (no id) and `content/:type/:id`. */
export default function ContentEditPage() {
  const { type, id } = useParams();
  const config = CONTENT_TYPES.find((c) => c.key === type);
  return config ? <ContentEdit key={`${type}/${id ?? ""}`} config={config} id={id} /> : <AdminNotFoundPage />;
}

interface SaveError {
  summary: string;
  details: string[];
}

function ContentEdit({ config, id }: { config: ContentTypeConfig; id?: string }) {
  const { token } = useAdminSession();
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<string, unknown> | null>(() => (id ? null : config.emptyItem()));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  /** A failure that belongs to no single field. */
  const [saveError, setSaveError] = useState<SaveError | null>(null);

  useEffect(() => {
    if (!id) return;
    let current = true;
    getDraft(token, config.key, id).then(
      (draft) => current && setValues(draft),
      (err) => current && setLoadError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      current = false;
    };
    // Not keyed on token: loading again after a re-login would overwrite unsaved edits.
  }, [config.key, id]);

  const listPath = `/admin/content/${config.key}`;
  const backToList = () => navigate(listPath);

  // Every edit passes through here, so this is where unsaved changes can be tracked (A17).
  const changeValues = (patch: Record<string, unknown>) => {
    setValues((current) => ({ ...current, ...patch }));
    setFieldErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in patch))));
  };

  const showFieldErrors = (errors: FieldErrors) => {
    // Rendered before the focus moves, so a screen reader reads the message with the field.
    flushSync(() => setFieldErrors(errors));
    const first = config.fields.find((field) => errors[field.key]);
    if (first) document.getElementById(contentFieldId(first.key))?.focus();
  };

  const showSaveFailure = (err: unknown) => {
    if (!(err instanceof AdminApiError)) {
      setSaveError({ summary: err instanceof Error ? err.message : String(err), details: [] });
      return;
    }
    const known = Object.entries(err.fieldErrors).filter(([key]) => config.fields.some((field) => field.key === key));
    const details = err.details.filter((detail) => !known.some(([key]) => detail.startsWith(`${key} `)));
    if (known.length === 0 || details.length > 0) setSaveError({ summary: err.summary, details });
    if (known.length > 0) showFieldErrors(Object.fromEntries(known));
  };

  const save = async () => {
    if (!values || saving) return;
    setSaveError(null);
    const errors = validateContent(config.key, values);
    showFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      if (id) {
        await updateDraft(token, config.key, id, values);
      } else {
        await createDraft(token, config.key, values);
      }
      backToList();
    } catch (err) {
      showSaveFailure(err);
    } finally {
      setSaving(false);
    }
  };

  const errorCount = Object.keys(fieldErrors).length;

  return (
    <>
      <PageHeader
        title={`${id ? "編輯" : "新增"} ${config.label}`}
        back={{ to: listPath, label: `返回 ${config.label} 列表` }}
      />

      {loadError && (
        <div className="mt-8 max-w-prose">
          <InlineAlert title="無法開啟這筆內容">{loadError}</InlineAlert>
        </div>
      )}
      {!values && !loadError && (
        <p role="status" className="mt-8 text-small text-text-secondary">
          載入中…
        </p>
      )}

      {values && (
        <form
          // The browser's own messages would hide ours.
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void save();
          }}
          className="mt-8 max-w-prose space-y-8"
        >
          <ContentForm
            config={config}
            values={values}
            errors={fieldErrors}
            isNew={!id}
            token={token}
            onChange={changeValues}
          />

          <div className="space-y-4 border-t border-border pt-8">
            {errorCount > 0 && <InlineAlert title={`有 ${errorCount} 個欄位需要修正，尚未儲存`} />}
            {saveError && (
              <InlineAlert title={saveError.summary}>
                {saveError.details.length > 0 && (
                  <ul>
                    {saveError.details.map((detail) => (
                      <li key={detail}>{detail}</li>
                    ))}
                  </ul>
                )}
              </InlineAlert>
            )}
            <div className="flex gap-2">
              <Button type="submit" busy={saving} busyLabel="儲存中…">
                儲存草稿
              </Button>
              <Button variant="secondary" onClick={backToList}>
                取消
              </Button>
            </div>
          </div>
        </form>
      )}
    </>
  );
}
