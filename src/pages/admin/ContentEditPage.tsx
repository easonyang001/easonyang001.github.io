import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import ContentForm, { contentFieldId } from "../../components/admin/ContentForm.tsx";
import InlineAlert from "../../components/admin/ui/InlineAlert.tsx";
import PageHeader from "../../components/admin/ui/PageHeader.tsx";
import SaveBar from "../../components/admin/ui/SaveBar.tsx";
import { AdminApiError } from "../../lib/admin/apiClient.ts";
import { createDraft, getDraft, updateDraft } from "../../lib/admin/content.ts";
import { CONTENT_TYPES, type ContentTypeConfig } from "../../lib/admin/contentFields.ts";
import { useImageCleanup } from "../../lib/admin/useImageCleanup.ts";
import { useUnsavedGuard } from "../../lib/admin/useUnsavedGuard.ts";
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

/** An empty field counts as the same value however it is stored. */
const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");

/** Storage paths of the images an item refers to. */
const imagePaths = (config: ContentTypeConfig, values: Record<string, unknown> | null) =>
  config.fields
    .map((field) => field.pathKey && values?.[field.pathKey])
    .filter((path): path is string => typeof path === "string" && path !== "");

function ContentEdit({ config, id }: { config: ContentTypeConfig; id?: string }) {
  const { token } = useAdminSession();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [values, setValues] = useState<Record<string, unknown> | null>(() => (id ? null : config.emptyItem()));
  /** What the backend has, or the empty form of a new item. */
  const [savedValues, setSavedValues] = useState(values);
  // A new item moves to its own URL when it is created, and brings the time along.
  const [savedAt, setSavedAt] = useState<number | null>(() => (state as { savedAt?: number } | null)?.savedAt ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  /** A failure that belongs to no single field. */
  const [saveError, setSaveError] = useState<SaveError | null>(null);
  const [failed, setFailed] = useState(false);

  const dirty = Object.entries(values ?? {}).some(([key, value]) => !sameValue(value, savedValues?.[key]));
  const allowLeaving = useUnsavedGuard(dirty);
  const imageCleanup = useImageCleanup(token);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    let current = true;
    getDraft(token, config.key, id).then(
      (draft) => {
        if (!current) return;
        setValues(draft);
        setSavedValues(draft);
      },
      (err) => current && setLoadError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      current = false;
    };
    // Not keyed on token: loading again after a re-login would overwrite unsaved edits.
  }, [config.key, id]);

  const listPath = `/admin/content/${config.key}`;

  const changeValues = (patch: Record<string, unknown>) => {
    setValues((current) => ({ ...current, ...patch }));
    setFailed(false);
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
    if (Object.keys(errors).length > 0) {
      setFailed(true);
      return;
    }

    setFailed(false);
    setSaving(true);
    const images = imageCleanup.saving(imagePaths(config, savedValues), imagePaths(config, values));
    try {
      if (id) {
        const { status } = await updateDraft(token, config.key, id, values);
        // The website shows a published item's old image until the change is merged.
        images.saved(status === "draft");
      } else {
        const created = await createDraft(token, config.key, values);
        images.saved(true);
        if (!mounted.current) return;
        allowLeaving();
        // Replaced, so Back does not reopen the empty form.
        navigate(`${listPath}/${created.id}`, { replace: true, state: { savedAt: Date.now() } });
        return;
      }
      // Not the response: the form may have been edited while it was on its way.
      setSavedValues(values);
      setSavedAt(Date.now());
      setSaving(false);
    } catch (err) {
      // Without a clear refusal, the item may have been saved with its new images.
      if (err instanceof AdminApiError && err.status >= 400 && err.status < 500) images.refused();
      // Rendered now, because an inert form cannot take the focus.
      flushSync(() => {
        setSaving(false);
        setFailed(true);
      });
      showSaveFailure(err);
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
          className="mt-8 max-w-prose"
        >
          {/* The scroll margin keeps a focused field clear of the save bar. Creating moves to
              another URL, which would drop anything typed meanwhile. */}
          <div className="space-y-8 pb-8 [&_*]:scroll-mb-32" {...(saving && !id && { inert: "" })}>
            <ContentForm
              config={config}
              values={values}
              errors={fieldErrors}
              isNew={!id}
              token={token}
              onChange={changeValues}
              onImageUploaded={imageCleanup.uploaded}
            />
          </div>

          <SaveBar saving={saving} failed={failed} dirty={dirty} savedAt={savedAt} onCancel={() => navigate(listPath)}>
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
          </SaveBar>
        </form>
      )}
    </>
  );
}
