import { safeLinkHref } from "../safeLink.ts";
import type { ContentType } from "./content.ts";
import { CONTENT_TYPES, type FieldSpec } from "./contentFields.ts";

/** Error message per field key. A field without an error has no entry. */
export type FieldErrors = Record<string, string>;

const SLUG_RE = /^[a-z0-9-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const REQUIRED = "此欄位為必填";

function validateField(field: FieldSpec, value: unknown): string | null {
  // These two follow the server exactly: undefined means "not sent", null is an error.
  if (field.kind === "tags") {
    const ok = value === undefined || (Array.isArray(value) && value.every((v) => typeof v === "string"));
    return ok ? null : "格式不正確，請重新輸入各個項目";
  }
  if (field.kind === "select") {
    if (value === undefined && !field.required) return null;
    return typeof value === "string" && field.options?.includes(value) ? null : "請從清單中選擇一個選項";
  }

  if (value === undefined || value === null || value === "") return field.required ? REQUIRED : null;
  if (field.kind === "number") return Number.isInteger(value) ? null : "請輸入整數";
  if (typeof value !== "string") return "請輸入文字";
  if (field.required && !value.trim()) return REQUIRED;

  if (field.slugify && !SLUG_RE.test(value)) return "只能使用小寫英文字母、數字與連字號（-）";
  if (field.kind === "date" && !DATE_RE.test(value)) return "日期格式須為 YYYY-MM-DD";
  if (field.maxLength !== undefined && value.length > field.maxLength) {
    return `最多 ${field.maxLength} 個字元，目前 ${value.length} 個`;
  }
  if ((field.format === "url" || field.kind === "image") && !safeLinkHref(value)) {
    return "請輸入 https:// 開頭的網址，或以 / 開頭的站內路徑；沒有連結請留空";
  }
  if (field.format === "email" && !EMAIL_RE.test(value)) return "請輸入有效的電子郵件地址";
  return null;
}

/**
 * Checks a content item before it is sent. Everything `validate` in
 * server/src/routes/content.ts rejects is rejected here too; the URL and email
 * format checks exist only here. server/test/contentValidation.test.ts runs
 * both sides on the same fixtures.
 */
export function validateContent(type: ContentType, values: Record<string, unknown>): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of CONTENT_TYPES.find((c) => c.key === type)?.fields ?? []) {
    const error = validateField(field, values[field.key]);
    if (error) errors[field.key] = error;
  }
  return errors;
}
