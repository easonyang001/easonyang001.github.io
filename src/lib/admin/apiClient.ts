/**
 * The one place the admin UI talks to its backend: attaches the session
 * token, and turns every failure into an AdminApiError with a message ready
 * to show (繁體中文) plus the structure a form or dialog needs.
 *
 * The backend keeps its own wording, so its known messages are mapped here.
 */

export interface AdminApiErrorInit {
  status: number;
  summary: string;
  details?: string[];
  fieldErrors?: Record<string, string>;
  retryAfterSeconds?: number;
}

export class AdminApiError extends Error {
  /** HTTP status, or 0 when the backend could not be reached. */
  readonly status: number;
  /** What went wrong, without the details. `message` is this plus the details on one line. */
  readonly summary: string;
  /** The backend's `details` list: validation messages on 400, removed slugs on a publish 409. */
  readonly details: string[];
  /** Validation messages keyed by the backend's field name, e.g. `news_id`. */
  readonly fieldErrors: Record<string, string>;
  /** From Retry-After on a rate limit. Cross-origin, only readable if the backend exposes the header. */
  readonly retryAfterSeconds?: number;

  constructor({ status, summary, details = [], fieldErrors = {}, retryAfterSeconds }: AdminApiErrorInit) {
    super(details.length > 0 ? `${summary}：${details.join("；")}` : summary);
    this.name = "AdminApiError";
    this.status = status;
    this.summary = summary;
    this.details = details;
    this.fieldErrors = fieldErrors;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  /** For a publish that would remove live entries, `details` lists their slugs. */
  get isConflict(): boolean {
    return this.status === 409;
  }
}

export interface AdminRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Session JWT, sent as a Bearer header. */
  token?: string;
  /** Sent as the JSON body. */
  json?: unknown;
  /** Set when the caller deals with a 401 itself, so the registered handler stays quiet. */
  skipUnauthorizedHandler?: boolean;
}

/** Resolves with a new token to send the refused request again, or null to let it fail. */
type UnauthorizedHandler = (error: AdminApiError, rejectedToken?: string) => Promise<string | null>;

let unauthorizedHandler: UnauthorizedHandler | null = null;

/** Registers what happens when a session is rejected. Returns a function that unregisters it. */
export function onUnauthorized(handler: UnauthorizedHandler): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) unauthorizedHandler = null;
  };
}

const KNOWN_ERRORS = new Map<string, string>([
  ["Invalid username or password", "帳號或密碼錯誤"],
  ["username and password are required", "請輸入帳號和密碼"],
  ["Too many login attempts. Try again later.", "嘗試次數過多，請 15 分鐘後再試"],
  ["Missing token", "請先登入"],
  ["Invalid or expired token", "登入已到期，請重新登入"],
  ["Origin not allowed", "這個網址不能使用後台服務"],
  ["Internal error", "後台服務發生錯誤，請稍後再試"],
  ["Unknown content type", "不支援的內容類型"],
  ["Invalid content", "內容未通過檢查"],
  ["Not found", "找不到這筆內容"],
  ["Only drafts can be deleted", "只能刪除草稿"],
  ["Only drafts can be edited", "只能編輯草稿"],
  ["Failed to load content", "無法載入內容，請稍後再試"],
  ["Failed to create content", "無法新增內容，請稍後再試"],
  ["Failed to update content", "無法儲存內容，請稍後再試"],
  ["Failed to delete content", "無法刪除內容，請稍後再試"],
  ["Failed to publish content", "無法發布內容，請稍後再試"],
  ["Failed to archive content", "無法封存內容，請稍後再試"],
  ["Failed to list pull requests", "無法載入 Pull Request 列表，請稍後再試"],
  ["Unsupported image type", "不支援的圖片格式"],
  ["Invalid filename", "檔名無效"],
  ["Invalid path", "圖片路徑無效"],
  ["Failed to create upload URL", "無法開始上傳圖片，請稍後再試"],
  ["Failed to delete image", "無法刪除圖片，請稍後再試"],
  ["Failed to load news drafts", "無法載入新聞草稿，請稍後再試"],
  ["Failed to load news draft", "無法載入這份新聞草稿，請稍後再試"],
  ["Failed to update news draft", "無法儲存新聞草稿，請稍後再試"],
  ["Failed to reject news draft", "無法退回新聞草稿，請稍後再試"],
  ["Failed to reopen news draft", "無法重新開啟新聞草稿，請稍後再試"],
  ["Not found, or not rejected", "找不到這份草稿，或它已不是退回狀態"],
  ["Nothing to update", "沒有需要儲存的變更"],
  ["Not found, or not in draft status", "找不到這份草稿，或它已不是草稿狀態"],
  ["This draft has already been reviewed", "這份草稿已經審核過了"],
  ["Failed to save the News entry", "無法儲存新聞內容，請稍後再試"],
  ["Failed to load published content", "無法載入已發布的內容，請稍後再試"],
  [
    "News entry created, but failed to open the pull request. Retry publishing it from Content -> News.",
    "新聞已建立，但無法開啟 Pull Request。請到「內容 → 新聞」重新發布。",
  ],
]);

const FIELD_RULES: [RegExp, string][] = [
  [/^must be a lowercase-hyphen slug$/, "只能使用小寫英文、數字和連字號"],
  [/^must be YYYY-MM-DD$/, "日期格式必須是 YYYY-MM-DD"],
  [/^must be a real date in YYYY-MM-DD format$/, "必須是實際存在的日期，格式為 YYYY-MM-DD"],
  [/^must be an https:\/\/ URL or a path starting with \/$/, "必須是 https:// 開頭的網址，或以 / 開頭的站內路徑"],
  [/^must be an email address$/, "必須是有效的電子郵件地址"],
  [/^must be an integer from (\d+) to (\d+)$/, "必須是 $1 到 $2 之間的整數"],
  [/^must be (\d+)-(\d+) characters$/, "長度必須是 $1 到 $2 個字元"],
  [/^must be a non-empty string$/, "不能空白"],
  [/^must be a string$/, "必須是文字"],
  [/^must be an integer$/, "必須是整數"],
  [/^must be an array of strings$/, "必須是文字清單"],
  [/^is required$/, "必填"],
  [/^is invalid$/, "不是可用的選項"],
  [/^already exists$/, "已經有相同的值"],
];

/** Reads the backend's "<field> <rule>" messages, e.g. "news_id already exists". */
function parseFieldError(text: string): { field: string; message: string } | null {
  const match = /^([a-z][a-z0-9_]*) (.+)$/.exec(text);
  if (!match) return null;
  const [, field, rule] = match;
  for (const [pattern, translation] of FIELD_RULES) {
    if (pattern.test(rule)) return { field, message: rule.replace(pattern, translation) };
  }
  return null;
}

function statusMessage(status: number): string {
  if (status === 400) return "送出的內容有誤";
  if (status === 401) return "登入已到期，請重新登入";
  if (status === 403) return "沒有權限執行這個操作";
  if (status === 404) return "找不到這筆內容";
  if (status === 409) return "這個操作和現有內容衝突";
  if (status === 429) return "操作次數過多，請稍後再試";
  if (status >= 500) return "後台服務發生錯誤，請稍後再試";
  return `請求失敗（${status}）`;
}

function summarize(status: number, error: string | null): string {
  if (!error) return statusMessage(status);
  const known = KNOWN_ERRORS.get(error);
  if (known) return known;
  // Already Chinese: newer endpoints write their messages for the UI.
  if (/\p{Script=Han}/u.test(error)) return error;
  // Unmapped wording: keep it, since it may be the only clue to the cause.
  return `${statusMessage(status)}（${error}）`;
}

/** Only the delay form, which is what the backend sends; an HTTP date is ignored. */
function parseRetryAfter(value: string | null): number | undefined {
  return value && /^\d+$/.test(value) ? Number(value) : undefined;
}

function toApiError({ status, headers }: Response, body: unknown): AdminApiError {
  const { error, details } = (body ?? {}) as { error?: unknown; details?: unknown };
  const errorText = typeof error === "string" && error ? error : null;
  const fieldErrors: Record<string, string> = {};

  const describeField = (text: string): string | null => {
    const parsed = parseFieldError(text);
    if (!parsed) return null;
    fieldErrors[parsed.field] ??= parsed.message;
    return `${parsed.field} ${parsed.message}`;
  };

  // Some endpoints put a single field message in `error` instead of `details`.
  const summary = (errorText && describeField(errorText)) ?? summarize(status, errorText);
  const detailTexts = Array.isArray(details)
    ? details.map((detail) => describeField(String(detail)) ?? String(detail))
    : [];

  return new AdminApiError({
    status,
    summary,
    details: detailTexts,
    fieldErrors,
    retryAfterSeconds: parseRetryAfter(headers.get("Retry-After")),
  });
}

/** Resolves with the parsed JSON body (undefined when empty); rejects with an AdminApiError. */
export async function adminRequest<T = void>(path: string, options: AdminRequestOptions = {}): Promise<T> {
  const { method = "GET", token, json, skipUnauthorizedHandler = false } = options;
  const headers: Record<string, string> = {};
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  if (json !== undefined) headers["Content-Type"] = "application/json";
  const requestBody = json === undefined ? undefined : JSON.stringify(json);

  let response: Response;
  let text: string;
  try {
    response = await fetch(`${import.meta.env.VITE_API_BASE_URL}${path}`, { method, headers, body: requestBody });
    text = await response.text();
  } catch {
    throw new AdminApiError({ status: 0, summary: "無法連線到後台服務，請檢查網路後再試" });
  }

  let body: unknown;
  let isJson = true;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    isJson = false;
  }

  if (!response.ok) {
    const error = toApiError(response, body);
    if (error.isUnauthorized && !skipUnauthorizedHandler) {
      // A 401 is refused before the backend does anything, so sending it again is safe.
      const newToken = await unauthorizedHandler?.(error, token);
      if (newToken) return adminRequest<T>(path, { ...options, token: newToken, skipUnauthorizedHandler: true });
    }
    throw error;
  }
  if (!isJson) {
    throw new AdminApiError({ status: response.status, summary: "後台服務的回應格式不正確，請稍後再試" });
  }
  return body as T;
}
