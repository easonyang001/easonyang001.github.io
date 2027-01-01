import { Router } from "express";
import { audited, changedFields, type AuditAction } from "../audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { publishLimiter } from "./publishLimiter.js";
import { supabase } from "../supabase.js";
import { getFile, publishFileChange } from "../github.js";
import { isCalendarDate, isEmail, isSlug, isYear, MAX_YEAR, MIN_YEAR, safeLinkHref } from "../contentRules.js";
import { findRemovedSlugs } from "../publishGuard.js";
import { sanitizeNewsContent } from "../structuredNews.js";
import {
  newsToTypeScript,
  peopleToTypeScript,
  projectsToTypeScript,
  publicationsToTypeScript,
  type NewsRow,
  type PersonRow,
  type ProjectRow,
  type PublicationRow,
} from "../contentConverters.js";

function isNonEmptyString(v: unknown, max?: number): v is string {
  return typeof v === "string" && v.trim().length > 0 && (max === undefined || v.length <= max);
}
function isOptionalString(v: unknown): v is string | null | undefined {
  return v === undefined || v === null || typeof v === "string";
}
function isStringArray(v: unknown): v is string[] {
  return v === undefined || (Array.isArray(v) && v.every((x) => typeof x === "string"));
}
/** The form sends "" or null for a field left empty. */
function isOptional(v: unknown, isValid: (text: string) => boolean): boolean {
  return v === undefined || v === null || v === "" || (typeof v === "string" && isValid(v));
}
function isOptionalUrl(v: unknown): boolean {
  return isOptional(v, (text) => safeLinkHref(text) !== null);
}
/** False for a weekly brief or deep dive whose JSON is broken or incomplete. */
function isStorableNewsContent(content: string): boolean {
  try {
    sanitizeNewsContent(content);
    return true;
  } catch {
    return false;
  }
}
function isOneOf<T extends string>(v: unknown, options: readonly T[]): v is T {
  return typeof v === "string" && (options as readonly string[]).includes(v);
}

const NEWS_CATEGORIES = ["Publication", "Research Update", "Project", "Announcement", "Event"] as const;
const PROJECT_STATUSES = ["Active", "Completed", "On Hold"] as const;
const PUB_TYPES = [
  "Journal Article",
  "Conference Paper",
  "Full Paper",
  "Poster",
  "Workshop Paper",
  "Oral Presentation",
  "Preprint",
  "Research Note",
] as const;
const PUB_STATUSES = ["Published", "Under Review", "Accepted", "Preprint"] as const;

interface ContentTypeSpec {
  table: string;
  idColumn: string;
  titleColumn: string;
  filePath: string;
  writableFields: string[];
  validate: (body: Record<string, unknown>) => string[];
  sanitize: (body: Record<string, unknown>) => Record<string, unknown>;
  toTypeScript: (rows: unknown[]) => string;
}

export const SPECS: Record<string, ContentTypeSpec> = {
  news: {
    table: "content_news",
    idColumn: "news_id",
    titleColumn: "title",
    filePath: "src/data/news.ts",
    writableFields: [
      "news_id",
      "date",
      "category",
      "title",
      "summary",
      "content",
      "cover_image_url",
      "cover_image_path",
      "related_project_id",
      "related_publication_id",
      "external_url",
    ],
    validate: (b) => {
      const errors: string[] = [];
      if (!isNonEmptyString(b.news_id) || !isSlug(b.news_id)) errors.push("news_id must be a lowercase-hyphen slug");
      if (!isNonEmptyString(b.date) || !isCalendarDate(b.date)) errors.push("date must be a real date in YYYY-MM-DD format");
      if (!isOneOf(b.category, NEWS_CATEGORIES)) errors.push("category is invalid");
      if (!isNonEmptyString(b.title, 200)) errors.push("title must be 1-200 characters");
      if (!isNonEmptyString(b.summary, 500)) errors.push("summary must be 1-500 characters");
      if (!isOptionalString(b.content)) errors.push("content must be a string");
      if (typeof b.content === "string" && !isStorableNewsContent(b.content)) {
        errors.push("內文的週報或精讀 JSON 格式不正確或缺少欄位，請到新聞草稿頁編輯");
      }
      if (!isOptionalUrl(b.cover_image_url)) errors.push("cover_image_url must be an https:// URL or a path starting with /");
      if (!isOptionalString(b.related_project_id)) errors.push("related_project_id must be a string");
      if (!isOptionalString(b.related_publication_id)) errors.push("related_publication_id must be a string");
      if (!isOptionalUrl(b.external_url)) errors.push("external_url must be an https:// URL or a path starting with /");
      return errors;
    },
    sanitize: (b) => ({ ...b, content: typeof b.content === "string" ? sanitizeNewsContent(b.content) : b.content }),
    toTypeScript: (rows) => newsToTypeScript(rows as NewsRow[]),
  },
  projects: {
    table: "content_projects",
    idColumn: "project_id",
    titleColumn: "title",
    filePath: "src/data/projects.ts",
    writableFields: [
      "project_id",
      "title",
      "year",
      "project_status",
      "summary",
      "cover_image_url",
      "cover_image_path",
      "technologies",
      "research_areas",
    ],
    validate: (b) => {
      const errors: string[] = [];
      if (!isNonEmptyString(b.project_id) || !isSlug(b.project_id)) errors.push("project_id must be a lowercase-hyphen slug");
      if (!isNonEmptyString(b.title)) errors.push("title is required");
      if (!isYear(b.year)) errors.push(`year must be an integer from ${MIN_YEAR} to ${MAX_YEAR}`);
      if (!isOneOf(b.project_status, PROJECT_STATUSES)) errors.push("project_status is invalid");
      if (!isNonEmptyString(b.summary)) errors.push("summary is required");
      if (!isOptionalUrl(b.cover_image_url)) errors.push("cover_image_url must be an https:// URL or a path starting with /");
      if (!isStringArray(b.technologies)) errors.push("technologies must be an array of strings");
      if (!isStringArray(b.research_areas)) errors.push("research_areas must be an array of strings");
      return errors;
    },
    sanitize: (b) => b,
    toTypeScript: (rows) => projectsToTypeScript(rows as ProjectRow[]),
  },
  people: {
    table: "content_people",
    idColumn: "person_id",
    titleColumn: "name",
    filePath: "src/data/people.ts",
    writableFields: [
      "person_id",
      "name",
      "roles",
      "biography",
      "research_interests",
      "avatar_url",
      "avatar_path",
      "email",
      "github_url",
      "scholar_url",
      "linkedin_url",
      "orcid",
      "location_country",
      "location_city",
    ],
    validate: (b) => {
      const errors: string[] = [];
      if (!isNonEmptyString(b.person_id) || !isSlug(b.person_id)) errors.push("person_id must be a lowercase-hyphen slug");
      if (!isNonEmptyString(b.name)) errors.push("name is required");
      if (!isStringArray(b.roles)) errors.push("roles must be an array of strings");
      if (!isStringArray(b.research_interests)) errors.push("research_interests must be an array of strings");
      if (!isOptionalString(b.biography)) errors.push("biography must be a string");
      if (!isOptionalString(b.location_country)) errors.push("location_country must be a string");
      if (!isOptionalString(b.location_city)) errors.push("location_city must be a string");
      if (!isOptionalUrl(b.avatar_url)) errors.push("avatar_url must be an https:// URL or a path starting with /");
      if (!isOptional(b.email, isEmail)) errors.push("email must be an email address");
      if (!isOptionalUrl(b.github_url)) errors.push("github_url must be an https:// URL or a path starting with /");
      if (!isOptionalUrl(b.scholar_url)) errors.push("scholar_url must be an https:// URL or a path starting with /");
      if (!isOptionalUrl(b.linkedin_url)) errors.push("linkedin_url must be an https:// URL or a path starting with /");
      if (!isOptionalString(b.orcid)) errors.push("orcid must be a string");
      return errors;
    },
    sanitize: (b) => b,
    toTypeScript: (rows) => peopleToTypeScript(rows as PersonRow[]),
  },
  publications: {
    table: "content_publications",
    idColumn: "pub_id",
    titleColumn: "title",
    filePath: "src/data/publications.ts",
    writableFields: [
      "pub_id",
      "title",
      "authors",
      "year",
      "venue",
      "pub_type",
      "pub_status",
      "abstract",
      "keywords",
      "research_areas",
      "pdf_url",
      "doi",
      "code_url",
      "bibtex",
    ],
    validate: (b) => {
      const errors: string[] = [];
      if (!isNonEmptyString(b.pub_id) || !isSlug(b.pub_id)) errors.push("pub_id must be a lowercase-hyphen slug");
      if (!isNonEmptyString(b.title)) errors.push("title is required");
      if (!isYear(b.year)) errors.push(`year must be an integer from ${MIN_YEAR} to ${MAX_YEAR}`);
      if (!isOneOf(b.pub_type, PUB_TYPES)) errors.push("pub_type is invalid");
      if (b.pub_status !== undefined && !isOneOf(b.pub_status, PUB_STATUSES)) errors.push("pub_status is invalid");
      if (!isStringArray(b.authors)) errors.push("authors must be an array of strings");
      if (!isOptionalString(b.venue)) errors.push("venue must be a string");
      if (!isOptionalString(b.abstract)) errors.push("abstract must be a string");
      if (!isOptionalUrl(b.pdf_url)) errors.push("pdf_url must be an https:// URL or a path starting with /");
      if (!isOptionalUrl(b.doi)) errors.push("doi must be an https:// URL or a path starting with /");
      if (!isOptionalUrl(b.code_url)) errors.push("code_url must be an https:// URL or a path starting with /");
      if (!isOptionalString(b.bibtex)) errors.push("bibtex must be a string");
      if (!isStringArray(b.keywords)) errors.push("keywords must be an array of strings");
      if (!isStringArray(b.research_areas)) errors.push("research_areas must be an array of strings");
      return errors;
    },
    sanitize: (b) => b,
    toTypeScript: (rows) => publicationsToTypeScript(rows as PublicationRow[]),
  },
};

function pick(body: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (body[f] !== undefined) out[f] = body[f];
  return out;
}

export const contentRouter = Router();
contentRouter.use(requireAuth);

contentRouter.param("type", (_req, res, next, type) => {
  if (!Object.prototype.hasOwnProperty.call(SPECS, type)) {
    res.status(400).json({ error: "Unknown content type" });
    return;
  }
  next();
});

/** The :type is safe to record: the param check above has already refused unknown ones. */
const auditedContent = (action: AuditAction, handler: Parameters<typeof audited>[2]) =>
  audited(action, (req) => req.params.type, handler);

contentRouter.get("/:type/drafts", async (req, res) => {
  const spec = SPECS[req.params.type];
  const { data, error } = await supabase
    .from(spec.table)
    .select(`id, status, ${spec.idColumn}, ${spec.titleColumn}, created_at, updated_at`)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Content list failed:", error);
    res.status(502).json({ error: "Failed to load content" });
    return;
  }
  res.json(data);
});

contentRouter.get("/:type/drafts/:id", async (req, res) => {
  const spec = SPECS[req.params.type];
  const { data, error } = await supabase.from(spec.table).select("*").eq("id", req.params.id).maybeSingle();

  if (error) {
    console.error("Content read failed:", error);
    res.status(502).json({ error: "Failed to load content" });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(data);
});

contentRouter.post("/:type/drafts", auditedContent("create", async (req, res, audit) => {
  const spec = SPECS[req.params.type];
  const body = (req.body ?? {}) as Record<string, unknown>;
  const errors = spec.validate(body);
  if (errors.length > 0) {
    res.status(400).json({ error: "Invalid content", details: errors });
    return;
  }

  const { data, error } = await supabase
    .from(spec.table)
    .insert(spec.sanitize(pick(body, spec.writableFields)))
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      res.status(409).json({ error: `${spec.idColumn} already exists` });
      return;
    }
    console.error("Content create failed:", error);
    res.status(502).json({ error: "Failed to create content" });
    return;
  }
  audit.entityId = data.id;
  audit.slug = data[spec.idColumn];
  res.status(201).json(data);
}));

contentRouter.put("/:type/drafts/:id", auditedContent("update", async (req, res, audit) => {
  const spec = SPECS[req.params.type];
  const body = (req.body ?? {}) as Record<string, unknown>;
  const errors = spec.validate(body);
  if (errors.length > 0) {
    res.status(400).json({ error: "Invalid content", details: errors });
    return;
  }

  // Only to record which fields changed, so a failure here does not stop the update.
  const { data: before } = await supabase.from(spec.table).select("*").eq("id", req.params.id).maybeSingle();

  const { data, error } = await supabase
    .from(spec.table)
    .update(spec.sanitize(pick(body, spec.writableFields)))
    .eq("id", req.params.id)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      res.status(409).json({ error: `${spec.idColumn} already exists` });
      return;
    }
    console.error("Content update failed:", error);
    res.status(502).json({ error: "Failed to update content" });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  audit.slug = data[spec.idColumn];
  if (before) audit.fields = changedFields(before, data, spec.writableFields);
  res.json(data);
}));

contentRouter.delete("/:type/drafts/:id", auditedContent("delete", async (req, res, audit) => {
  const spec = SPECS[req.params.type];
  const { data: existing, error: readError } = await supabase
    .from(spec.table)
    .select("*")
    .eq("id", req.params.id)
    .maybeSingle();

  if (readError) {
    console.error("Content read failed:", readError);
    res.status(502).json({ error: "Failed to load content" });
    return;
  }
  if (!existing) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  audit.slug = existing[spec.idColumn];
  if (existing.status !== "draft") {
    res.status(403).json({ error: "Only drafts can be deleted" });
    return;
  }

  const { error } = await supabase.from(spec.table).delete().eq("id", req.params.id);
  if (error) {
    console.error("Content delete failed:", error);
    res.status(502).json({ error: "Failed to delete content" });
    return;
  }
  res.status(204).end();
}));

contentRouter.patch("/:type/drafts/:id/publish", publishLimiter, auditedContent("publish", async (req, res, audit) => {
  const type = req.params.type;
  const spec = SPECS[type];
  const confirmRemovals = (req.body as Record<string, unknown> | undefined)?.confirmRemovals === true;
  audit.confirmedRemovals = confirmRemovals;

  const { data: rows, error: listError } = await supabase
    .from(spec.table)
    .select("*")
    .order("created_at", { ascending: false });

  if (listError || !rows) {
    console.error("Content publish (load) failed:", listError);
    res.status(502).json({ error: "Failed to publish content" });
    return;
  }
  const target = rows.find((row) => row.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  audit.slug = target[spec.idColumn];

  // The file as it will be once this row is published. Nothing has been
  // written yet, so a refusal below leaves the row's status untouched.
  const fileContent = spec.toTypeScript(
    rows.filter((row) => row.status === "published" || row.id === req.params.id)
  );

  if (!confirmRemovals) {
    let removedSlugs: string[];
    try {
      const current = await getFile(spec.filePath);
      removedSlugs = findRemovedSlugs(current.content, fileContent);
    } catch (err) {
      console.error("Content publish (removal check) failed:", err);
      res.status(502).json({ error: "無法檢查網站上的現有內容，尚未發布。請稍後再試。" });
      return;
    }
    if (removedSlugs.length > 0) {
      res.status(409).json({
        error: `發布後會從網站移除 ${removedSlugs.length} 筆現有內容，尚未發布`,
        details: removedSlugs,
      });
      return;
    }
  }

  let pr: Awaited<ReturnType<typeof publishFileChange>>;
  try {
    pr = await publishFileChange(
      `content/${type}`,
      spec.filePath,
      fileContent,
      `content: update ${type}`,
      `content: update ${type}`,
      "Published via the /admin panel. Review before merging — this never writes to main directly."
    );
  } catch (err) {
    console.error("Content publish (GitHub PR) failed:", err);
    res.status(502).json({ error: "無法開啟 Pull Request，尚未發布，狀態維持不變。請稍後再試。" });
    return;
  }

  audit.prNumber = pr.prNumber;

  // Only now that the PR exists does the row count as published.
  const { data: published, error: publishError } = await supabase
    .from(spec.table)
    .update({ status: "published" })
    .eq("id", req.params.id)
    .select()
    .maybeSingle();

  if (publishError || !published) {
    // The PR is already open, so name it: retrying blindly would open a second one.
    console.error("Content publish (status update) failed:", publishError ?? "row no longer exists");
    res.status(502).json({
      error: `已開啟 Pull Request #${pr.prNumber}，但無法把這筆內容標記為已發布。重試前請先關閉該 PR：${pr.prUrl}`,
      prUrl: pr.prUrl,
      prNumber: pr.prNumber,
    });
    return;
  }
  res.json({ prUrl: pr.prUrl, prNumber: pr.prNumber });
}));

contentRouter.patch("/:type/drafts/:id/archive", auditedContent("archive", async (req, res, audit) => {
  const spec = SPECS[req.params.type];
  const { data, error } = await supabase
    .from(spec.table)
    .update({ status: "archived" })
    .eq("id", req.params.id)
    .select()
    .maybeSingle();

  if (error) {
    console.error("Content archive failed:", error);
    res.status(502).json({ error: "Failed to archive content" });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  audit.slug = data[spec.idColumn];
  res.json(data);
}));
