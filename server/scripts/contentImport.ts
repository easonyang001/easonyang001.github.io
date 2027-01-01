import { readRows, TABLES, type Queryable } from "./contentDb.js";
import {
  CONTENT_TYPES,
  diffContent,
  formatDiff,
  rowToItem,
  type ContentItem,
  type ContentType,
  type DbRow,
} from "../src/contentDiff.js";

/**
 * Makes the content_* tables hold what src/data/*.ts holds, so that the next
 * publish regenerates the same files. The repo wins on every difference. Only
 * INSERT and UPDATE are ever issued; rows that exist only in the database are
 * left alone.
 */

const ID_COLUMNS: Record<ContentType, string> = {
  news: "news_id",
  publications: "pub_id",
  projects: "project_id",
  people: "person_id",
};

/** Item field -> column: the inverse of rowToItem (the round-trip test keeps them aligned). */
const COLUMNS: Record<ContentType, Record<string, string>> = {
  news: {
    slug: "news_id",
    date: "date",
    category: "category",
    title: "title",
    summary: "summary",
    content: "content",
    coverImageUrl: "cover_image_url",
    relatedProjectSlug: "related_project_id",
    relatedPublicationSlug: "related_publication_id",
    externalUrl: "external_url",
  },
  publications: {
    slug: "pub_id",
    title: "title",
    authors: "authors",
    year: "year",
    venue: "venue",
    type: "pub_type",
    status: "pub_status",
    abstract: "abstract",
    keywords: "keywords",
    researchAreas: "research_areas",
    pdfUrl: "pdf_url",
    doiUrl: "doi",
    codeUrl: "code_url",
    bibtex: "bibtex",
  },
  // readMoreUrl has no column: publishing always writes null.
  projects: {
    slug: "project_id",
    title: "title",
    year: "year",
    status: "project_status",
    summary: "summary",
    coverImageUrl: "cover_image_url",
    technologies: "technologies",
    researchAreas: "research_areas",
  },
  // avatarInitials has no column: publishing derives it from the name.
  people: {
    slug: "person_id",
    name: "name",
    roles: "roles",
    biography: "biography",
    researchInterests: "research_interests",
    avatarUrl: "avatar_url",
    email: "email",
    githubUrl: "github_url",
    scholarUrl: "scholar_url",
    linkedinUrl: "linkedin_url",
    orcid: "orcid",
    locationCountry: "location_country",
    locationCity: "location_city",
  },
};

export function itemToRow(type: ContentType, item: ContentItem): DbRow {
  const row: DbRow = { status: "published" };
  for (const [field, column] of Object.entries(COLUMNS[type])) row[column] = item[field] || null;
  return row;
}

interface RowWrite {
  slug: string;
  values: Record<string, unknown>;
}

export interface ImportPlan {
  type: ContentType;
  inserts: RowWrite[];
  /** Only the columns that change. created_at appears when the row has to move to keep the repo's order. */
  updates: RowWrite[];
  /** Published rows the repo does not have. Never touched, but the next publish adds them to the file. */
  extraPublished: string[];
  /** Repo values that publishing cannot reproduce, whatever the database holds. */
  notStorable: { slug: string; field: string; repo: unknown; published: unknown }[];
  /** Human-readable differences, as printed by diff-content. */
  report: string;
}

/**
 * Publishing writes rows newest first, so file order is created_at order.
 * Walks the repo list from its last entry up and keeps every existing
 * created_at that already fits; others move to just after the entry below.
 */
function creationTimes(slugs: string[], existing: Map<string, number>, now: number): Map<string, number> {
  const known = slugs.flatMap((slug) => existing.get(slug) ?? []);
  let previous = Math.min(now, ...known) - (slugs.length + 1);
  const times = new Map<string, number>();
  for (const slug of [...slugs].reverse()) {
    const current = existing.get(slug);
    previous = current !== undefined && current > previous ? current : previous + 1;
    times.set(slug, previous);
  }
  return times;
}

export function planImport(type: ContentType, repoItems: ContentItem[], rows: DbRow[], now: number): ImportPlan {
  const slugs = repoItems.map((item) => item.slug);
  const duplicate = slugs.find((slug, i) => slugs.indexOf(slug) !== i);
  if (duplicate !== undefined) throw new Error(`src/data/${type}.ts 有重複的 slug：${duplicate}`);

  // Compare what publishing would write (e.g. "" becomes null), so a second run finds nothing to do.
  const target = new Map(repoItems.map((item) => [item.slug, itemToRow(type, item)]));
  const publishable = repoItems.map((item) => rowToItem(type, target.get(item.slug)!));
  const notStorable = repoItems.flatMap((item, i) =>
    Object.keys(item)
      .filter((field) => JSON.stringify(item[field] || null) !== JSON.stringify(publishable[i][field] || null))
      .map((field) => ({ slug: item.slug, field, repo: item[field], published: publishable[i][field] }))
  );

  const diff = diffContent(type, publishable, rows);
  const existing = new Map(
    rows.map((row) => [row[ID_COLUMNS[type]] as string, Date.parse(row.created_at as string)])
  );
  const times = creationTimes(slugs, existing, now);
  const isoTime = (slug: string) => new Date(times.get(slug)!).toISOString();

  const changed = new Map(diff.different.map((entry) => [entry.slug, entry]));
  const inserts: RowWrite[] = [];
  const updates: RowWrite[] = [];
  for (const slug of slugs) {
    const row = target.get(slug)!;
    if (!existing.has(slug)) {
      inserts.push({ slug, values: { ...row, created_at: isoTime(slug) } });
      continue;
    }
    const values: Record<string, unknown> = {};
    const entry = changed.get(slug);
    for (const { field } of entry?.fields ?? []) {
      const column = COLUMNS[type][field];
      if (column) values[column] = row[column];
    }
    if (entry && entry.dbStatus !== "published") values.status = "published";
    if (times.get(slug) !== existing.get(slug)) values.created_at = isoTime(slug);
    if (Object.keys(values).length > 0) updates.push({ slug, values });
  }

  return {
    type,
    inserts,
    updates,
    extraPublished: diff.onlyInDb.filter((row) => row.dbStatus === "published").map((row) => row.slug),
    notStorable,
    report: formatDiff(diff),
  };
}

export function toStatements(plan: ImportPlan): { text: string; values: unknown[] }[] {
  const table = TABLES[plan.type];
  return [
    ...plan.inserts.map(({ values }) => {
      const columns = Object.keys(values);
      return {
        text: `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})`,
        values: Object.values(values),
      };
    }),
    ...plan.updates.map(({ slug, values }) => {
      const columns = Object.keys(values);
      return {
        text: `UPDATE ${table} SET ${columns.map((c, i) => `${c} = $${i + 1}`).join(", ")} WHERE ${ID_COLUMNS[plan.type]} = $${columns.length + 1}`,
        values: [...Object.values(values), slug],
      };
    }),
  ];
}

const writeCount = (plan: ImportPlan) => plan.inserts.length + plan.updates.length;

export function formatPlan(plan: ImportPlan): string {
  const lines = [plan.report, `  將執行：新增 ${plan.inserts.length} 筆、更新 ${plan.updates.length} 筆`];
  for (const { slug } of plan.inserts) lines.push(`    + ${slug}`);
  for (const { slug, values } of plan.updates) {
    const columns = Object.keys(values).map((c) => (c === "created_at" ? "created_at（調整順序）" : c));
    lines.push(`    ~ ${slug}：${columns.join("、")}`);
  }
  if (plan.extraPublished.length > 0) {
    lines.push("  注意：以下已發布的列不在 repo，不會更動；下次發布會加進檔案。不要的話請到後台封存：");
    lines.push(...plan.extraPublished.map((slug) => `    - ${slug}`));
  }
  if (plan.notStorable.length > 0) {
    lines.push("  注意：以下欄位資料庫無法保存，下次發布會改變：");
    for (const { slug, field, repo, published } of plan.notStorable) {
      lines.push(`    - ${slug} ${field}：${JSON.stringify(repo)} → ${JSON.stringify(published)}`);
    }
  }
  return lines.join("\n");
}

/**
 * Evaluates the table's own CHECK constraints against the planned rows with a
 * SELECT, so the dry run already reports values the database would reject.
 */
async function findRejected(client: Queryable, plan: ImportPlan, repoItems: ContentItem[]): Promise<string[]> {
  const written = new Set([...plan.inserts, ...plan.updates].map((write) => write.slug));
  const table = TABLES[plan.type];
  const { rows: checks } = await client.query(
    "SELECT conname, pg_get_expr(conbin, conrelid) AS expr FROM pg_constraint WHERE contype = 'c' AND conrelid = $1::regclass",
    [table]
  );
  const rejected: string[] = [];
  for (const item of repoItems) {
    if (!written.has(item.slug)) continue;
    const row = JSON.stringify(itemToRow(plan.type, item));
    for (const { conname, expr } of checks) {
      const { rows } = await client.query(
        `SELECT (${expr}) AS ok FROM jsonb_populate_record(NULL::${table}, $1::jsonb)`,
        [row]
      );
      if (rows[0]?.ok === false) rejected.push(`${plan.type} / ${item.slug}：不符合資料庫限制 ${conname}`);
    }
  }
  return rejected;
}

export interface ImportOptions {
  apply: boolean;
  repo: Record<ContentType, ContentItem[]>;
  log: (text: string) => void;
  now?: number;
  /** Types to leave untouched (e.g. placeholder [SAMPLE] projects the owner does not want imported). */
  skip?: readonly ContentType[];
}

/** All selected types run in one transaction: either everything is written or nothing is. */
export async function runImport(client: Queryable, { apply, repo, log, now = Date.now(), skip = [] }: ImportOptions): Promise<void> {
  const planAll = async () => {
    const plans: ImportPlan[] = [];
    for (const type of CONTENT_TYPES) {
      if (skip.includes(type)) {
        log(`== ${type}：略過（--skip）\n`);
        continue;
      }
      plans.push(planImport(type, repo[type], await readRows(client, type), now));
    }
    return plans;
  };

  await client.query(apply ? "BEGIN" : "BEGIN TRANSACTION READ ONLY");
  try {
    if (apply) {
      // Nobody can write from the admin panel between our read and our commit.
      await client.query("SET LOCAL lock_timeout = '10s'");
      await client.query(`LOCK TABLE ${Object.values(TABLES).join(", ")} IN SHARE ROW EXCLUSIVE MODE`);
    }
    const plans = await planAll();
    for (const plan of plans) log(`${formatPlan(plan)}\n`);

    const rejected: string[] = [];
    for (const plan of plans) rejected.push(...(await findRejected(client, plan, repo[plan.type])));
    if (rejected.length > 0) {
      throw new Error(`資料庫不接受以下條目，未寫入任何資料：\n${rejected.map((r) => `  - ${r}`).join("\n")}`);
    }

    const total = plans.reduce((sum, plan) => sum + writeCount(plan), 0);
    if (!apply) {
      await client.query("ROLLBACK");
      log(total === 0 ? "資料庫已與 repo 一致，不需匯入。" : `試跑完成：共 ${total} 筆待寫入。未寫入任何資料；加上 --apply 才會寫入。`);
      return;
    }

    for (const plan of plans) {
      for (const { text, values } of toStatements(plan)) await client.query(text, values);
    }
    const left = (await planAll()).filter((plan) => writeCount(plan) > 0).map((plan) => plan.type);
    if (left.length > 0) throw new Error(`寫入後仍與 repo 不同（${left.join("、")}），已全部復原。`);
    await client.query("COMMIT");
    log(total === 0 ? "資料庫已與 repo 一致，沒有寫入。" : `匯入完成：共寫入 ${total} 筆。請再執行 npm run diff-content 確認。`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  }
}

/** Dry run unless --apply is given. */
export function parseApply(args: string[]): boolean {
  const unknown = args.filter((arg) => arg !== "--apply" && arg !== "--dry-run");
  if (unknown.length > 0) throw new Error(`不認得的參數：${unknown.join(" ")}（可用：--dry-run、--apply）`);
  if (args.includes("--apply") && args.includes("--dry-run")) throw new Error("--apply 與 --dry-run 不能同時使用");
  return args.includes("--apply");
}
