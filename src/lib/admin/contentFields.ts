import type { ContentType } from "./content.ts";
import type { UploadImageType } from "./uploadImage.ts";

export type FieldKind = "text" | "textarea" | "code" | "number" | "date" | "select" | "tags" | "richtext" | "image";

/** The editor's sections, in display order. */
export const FIELD_GROUPS = [
  { key: "basic", label: "基本" },
  { key: "body", label: "內文" },
  { key: "links", label: "關聯與連結" },
] as const;

export interface FieldSpec {
  key: string;
  label: string;
  group: (typeof FIELD_GROUPS)[number]["key"];
  /** Shown under the field. */
  hint?: string;
  kind: FieldKind;
  required?: boolean;
  options?: readonly string[];
  /** image/richtext only -- which folder the upload goes in. */
  imageType?: UploadImageType;
  /** image only -- sibling column that stores the storage path, cleared together with the URL. */
  pathKey?: string;
  /** text only -- normalize input to the ^[a-z0-9-]+$ shape the backend requires. */
  slugify?: boolean;
  /** Longest value the backend accepts, in characters. */
  maxLength?: number;
  /** text only -- checked by validation.ts. Image fields are always checked as URLs. */
  format?: "url" | "email";
}

export interface ContentTypeConfig {
  key: ContentType;
  label: string;
  idKey: string;
  titleKey: string;
  fields: FieldSpec[];
  emptyItem: () => Record<string, unknown>;
}

const NEWS_CATEGORIES = ["Publication", "Research Update", "Project", "Announcement", "Event"];
const PROJECT_STATUSES = ["Active", "Completed", "On Hold"];
const PUB_TYPES = ["Journal Article", "Conference Paper", "Full Paper", "Poster", "Workshop Paper", "Oral Presentation", "Preprint", "Research Note"];
const PUB_STATUSES = ["Published", "Under Review", "Accepted", "Preprint"];

export const CONTENT_TYPES: ContentTypeConfig[] = [
  {
    key: "news",
    label: "News",
    idKey: "news_id",
    titleKey: "title",
    fields: [
      { key: "news_id", label: "網址代稱（slug）", group: "basic", kind: "text", required: true, slugify: true },
      { key: "date", label: "日期", group: "basic", kind: "date", required: true },
      { key: "category", label: "分類", group: "basic", kind: "select", required: true, options: NEWS_CATEGORIES },
      { key: "title", label: "標題", group: "basic", kind: "text", required: true, maxLength: 200 },
      { key: "summary", label: "摘要", group: "basic", kind: "textarea", required: true, maxLength: 500 },
      { key: "content", label: "內文", group: "body", kind: "richtext", imageType: "news" },
      { key: "cover_image_url", label: "封面圖", group: "body", kind: "image", imageType: "news", pathKey: "cover_image_path" },
      { key: "related_project_id", label: "相關專案的 slug", group: "links", kind: "text" },
      { key: "related_publication_id", label: "相關論文的 slug", group: "links", kind: "text" },
      { key: "external_url", label: "外部連結", group: "links", kind: "text", format: "url" },
    ],
    emptyItem: () => ({
      news_id: "",
      date: new Date().toISOString().slice(0, 10),
      category: NEWS_CATEGORIES[0],
      title: "",
      summary: "",
      content: "",
      cover_image_url: null,
      cover_image_path: null,
      related_project_id: null,
      related_publication_id: null,
      external_url: null,
    }),
  },
  {
    key: "projects",
    label: "Projects",
    idKey: "project_id",
    titleKey: "title",
    fields: [
      { key: "project_id", label: "網址代稱（slug）", group: "basic", kind: "text", required: true, slugify: true },
      { key: "title", label: "標題", group: "basic", kind: "text", required: true },
      { key: "year", label: "年份", group: "basic", kind: "number", required: true },
      { key: "project_status", label: "狀態", group: "basic", kind: "select", required: true, options: PROJECT_STATUSES },
      { key: "summary", label: "摘要", group: "body", kind: "textarea", required: true },
      { key: "cover_image_url", label: "封面圖", group: "body", kind: "image", imageType: "projects", pathKey: "cover_image_path" },
      { key: "technologies", label: "技術", group: "links", kind: "tags" },
      { key: "research_areas", label: "研究領域", group: "links", kind: "tags" },
    ],
    emptyItem: () => ({
      project_id: "",
      title: "",
      year: new Date().getFullYear(),
      project_status: PROJECT_STATUSES[0],
      summary: "",
      cover_image_url: null,
      cover_image_path: null,
      technologies: [],
      research_areas: [],
    }),
  },
  {
    key: "people",
    label: "People",
    idKey: "person_id",
    titleKey: "name",
    fields: [
      { key: "person_id", label: "網址代稱（slug）", group: "basic", kind: "text", required: true, slugify: true },
      { key: "name", label: "姓名", group: "basic", kind: "text", required: true },
      { key: "roles", label: "角色", group: "basic", kind: "tags" },
      { key: "biography", label: "簡介", group: "body", kind: "textarea" },
      { key: "research_interests", label: "研究興趣", group: "body", kind: "tags" },
      { key: "avatar_url", label: "頭像", group: "body", hint: "建議使用正方形照片", kind: "image", imageType: "people", pathKey: "avatar_path" },
      { key: "email", label: "Email", group: "links", kind: "text", format: "email" },
      { key: "github_url", label: "GitHub 網址", group: "links", kind: "text", format: "url" },
      { key: "scholar_url", label: "Google Scholar 網址", group: "links", kind: "text", format: "url" },
      { key: "linkedin_url", label: "LinkedIn 網址", group: "links", kind: "text", format: "url" },
      { key: "orcid", label: "ORCID", group: "links", kind: "text" },
      { key: "location_country", label: "所在國家", group: "links", hint: "用於 About 頁的研究網絡地圖", kind: "text" },
      { key: "location_city", label: "所在城市", group: "links", kind: "text" },
    ],
    emptyItem: () => ({
      person_id: "",
      name: "",
      roles: [],
      biography: null,
      research_interests: [],
      avatar_url: null,
      avatar_path: null,
      email: null,
      github_url: null,
      scholar_url: null,
      linkedin_url: null,
      orcid: null,
      location_country: null,
      location_city: null,
    }),
  },
  {
    key: "publications",
    label: "Publications",
    idKey: "pub_id",
    titleKey: "title",
    fields: [
      { key: "pub_id", label: "網址代稱（slug）", group: "basic", kind: "text", required: true, slugify: true },
      { key: "title", label: "標題", group: "basic", kind: "text", required: true },
      { key: "authors", label: "作者", group: "basic", kind: "tags" },
      { key: "year", label: "年份", group: "basic", kind: "number", required: true },
      { key: "venue", label: "發表處（venue）", group: "basic", kind: "text" },
      { key: "pub_type", label: "類型", group: "basic", kind: "select", required: true, options: PUB_TYPES },
      { key: "pub_status", label: "狀態", group: "basic", kind: "select", options: PUB_STATUSES },
      { key: "abstract", label: "摘要", group: "body", kind: "textarea" },
      { key: "keywords", label: "關鍵字", group: "body", kind: "tags" },
      { key: "research_areas", label: "研究領域", group: "body", kind: "tags" },
      { key: "pdf_url", label: "PDF 網址", group: "links", kind: "text", format: "url" },
      { key: "doi", label: "DOI 網址", group: "links", kind: "text", format: "url" },
      { key: "code_url", label: "程式碼網址", group: "links", kind: "text", format: "url" },
      { key: "bibtex", label: "BibTeX", group: "links", kind: "code" },
    ],
    emptyItem: () => ({
      pub_id: "",
      title: "",
      authors: [],
      year: new Date().getFullYear(),
      venue: null,
      pub_type: PUB_TYPES[0],
      pub_status: PUB_STATUSES[0],
      abstract: null,
      keywords: [],
      research_areas: [],
      pdf_url: null,
      doi: null,
      code_url: null,
      bibtex: null,
    }),
  },
];
