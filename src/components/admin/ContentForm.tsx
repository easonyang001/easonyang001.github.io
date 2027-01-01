import { lazy, Suspense, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { isStructuredContent } from "../../../server/src/contentRules.ts";
import { FIELD_GROUPS, type ContentTypeConfig, type FieldSpec } from "../../lib/admin/contentFields.ts";
import type { FieldErrors } from "../../lib/admin/validation.ts";
import { NEWS_DRAFTS } from "../../lib/admin/routes.ts";
import ImageUpload from "./ImageUpload.tsx";
import TagInput from "./TagInput.tsx";
import Field from "./ui/Field.tsx";
import { FOCUS_RING } from "./ui/fieldContext.ts";
import Select from "./ui/Select.tsx";
import Textarea from "./ui/Textarea.tsx";
import TextInput from "./ui/TextInput.tsx";

// The editor is most of the admin bundle and only this form needs it.
const RichTextEditor = lazy(() => import("./RichTextEditor.tsx"));

type Values = Record<string, unknown>;

interface ContentFormProps {
  config: ContentTypeConfig;
  values: Values;
  errors: FieldErrors;
  /** The slug can only be chosen before the item exists. */
  isNew: boolean;
  token: string;
  /** Receives only the keys that changed. */
  onChange: (patch: Values) => void;
  /** An image field's file is in storage, at this path. */
  onImageUploaded: (path: string) => void;
}

/** The id of a field's control, for moving the focus to it. */
export const contentFieldId = (key: string) => `content-${key}`;

/** Normalizes free typing into the ^[a-z0-9-]+$ shape the backend requires. */
function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

/** The fields of one content item, in three sections. Holds no state of its own. */
export default function ContentForm({ config, values, errors, isNew, token, onChange, onImageUploaded }: ContentFormProps) {
  return (
    <>
      {FIELD_GROUPS.map((group) => (
        <section key={group.key} aria-labelledby={`group-${group.key}`} className="border-t border-border pt-8">
          <h2 id={`group-${group.key}`} className="text-h4 text-text-primary">
            {group.label}
          </h2>
          <div className="mt-6 space-y-6">
            {config.fields
              .filter((field) => field.group === group.key)
              .map((field) => (
                <Field
                  key={field.key}
                  id={contentFieldId(field.key)}
                  label={field.label}
                  required={field.required}
                  error={errors[field.key]}
                  hint={fieldHint(field, values[field.key], isNew, field.key === config.titleKey)}
                  nativeLabel={(field.kind !== "richtext" || isStructuredContent(values[field.key])) && field.kind !== "image"}
                >
                  <Control
                    field={field}
                    value={values[field.key]}
                    isNew={isNew}
                    token={token}
                    onChange={onChange}
                    onImageUploaded={onImageUploaded}
                  />
                </Field>
              ))}
          </div>
        </section>
      ))}
    </>
  );
}

function fieldHint(field: FieldSpec, value: unknown, isNew: boolean, isTitle: boolean): ReactNode {
  if (isTitle && typeof value === "string" && value.startsWith("[SAMPLE]")) {
    return <span className="text-warning">範例內容，發布前請確認</span>;
  }
  if (field.kind === "richtext" && isStructuredContent(value)) {
    return (
      <>
        此條目由新聞草稿產生，請到
        <Link
          to={NEWS_DRAFTS.to}
          className={`inline-flex min-h-11 items-center rounded-md font-medium text-accent-hover underline underline-offset-4 md:min-h-0 ${FOCUS_RING}`}
        >
          新聞草稿頁
        </Link>
        編輯
      </>
    );
  }
  if (field.slugify) {
    return isNew ? "小寫英文字母、數字與連字號（-）；建立後不能修改" : "建立後不能修改，否則公開網址會失效";
  }
  if (field.kind === "date") return "格式：YYYY-MM-DD";
  if (field.kind === "tags") return "輸入後按 Enter 或逗號加入一項";
  if (field.maxLength) return `最多 ${field.maxLength} 個字元，目前 ${String(value ?? "").length} 個`;
  return field.hint;
}

interface ControlProps {
  field: FieldSpec;
  value: unknown;
  isNew: boolean;
  token: string;
  onChange: (patch: Values) => void;
  onImageUploaded: (path: string) => void;
}

function Control({ field, value, isNew, token, onChange, onImageUploaded }: ControlProps) {
  const set = (next: unknown) => onChange({ [field.key]: next });
  const text = String(value ?? "");

  switch (field.kind) {
    case "richtext":
      // A weekly brief or deep dive is JSON, which the editor would rewrite as HTML.
      if (isStructuredContent(value)) {
        return <Textarea readOnly rows={6} spellCheck={false} className="font-mono text-text-secondary" value={value} />;
      }
      return (
        <Suspense fallback={<p className="text-small text-text-secondary">載入編輯器…</p>}>
          <RichTextEditor value={text} onChange={set} token={token} imageType={field.imageType!} />
        </Suspense>
      );
    case "image": {
      const setImage = (url: string | null, path: string | null) =>
        onChange({ [field.key]: url, ...(field.pathKey && { [field.pathKey]: path }) });
      return (
        <ImageUpload
          type={field.imageType!}
          token={token}
          currentUrl={text || undefined}
          onUpload={(url, path) => {
            onImageUploaded(path);
            setImage(url, path);
          }}
          onRemove={() => setImage(null, null)}
        />
      );
    }
    case "tags":
      return <TagInput value={Array.isArray(value) ? value : []} onChange={set} />;
    case "select":
      return (
        <Select value={text} onChange={(e) => set(e.target.value)}>
          {/* Without this, a value outside the list would look like the first option. */}
          {!field.options?.includes(text) && <option value={text}>{text || "請選擇"}</option>}
          {field.options?.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
      );
    case "textarea":
      return <Textarea value={text} onChange={(e) => set(e.target.value)} />;
    case "code":
      return (
        <Textarea
          rows={6}
          spellCheck={false}
          className="font-mono"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      );
    case "number":
      return (
        <TextInput
          type="number"
          autoComplete="off"
          value={text}
          onChange={(e) => set(e.target.value === "" ? null : Number(e.target.value))}
        />
      );
    default:
      // No autocomplete anywhere: a DOI or venue must never come from a suggestion.
      return (
        <TextInput
          autoComplete="off"
          inputMode={field.kind === "date" ? "numeric" : field.format}
          // Changing the slug of an existing item would break its public URL.
          readOnly={!isNew && field.slugify}
          className={field.kind === "date" ? "font-mono" : "read-only:text-text-secondary"}
          value={text}
          onChange={(e) => set(field.slugify ? slugify(e.target.value) : e.target.value)}
        />
      );
  }
}
