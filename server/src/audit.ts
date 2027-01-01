import { randomUUID } from "node:crypto";
import type { RequestHandler, Response } from "express";
import { isSlug } from "./contentRules.js";
import type { AuthedRequest } from "./middleware/requireAuth.js";
import { supabase } from "./supabase.js";

export const AUDIT_ACTIONS = [
  "login",
  "create",
  "update",
  "publish",
  "submit",
  "archive",
  "delete",
  "approve",
  "reject",
  "reopen",
  "refresh",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const OUTCOMES = ["in_sync", "opened", "updated", "merged", "closed"] as const;

/**
 * What a handler may add to its entry. Names and numbers only: never a field's
 * value, a request body, a credential or anything typed into the login form.
 */
export interface AuditDetails {
  /** Only for sign-in, where there is no session yet. Take it from the users table, not the request. */
  actor?: string;
  /** Defaults to the :id of the route when that is a row id. */
  entityId?: string;
  slug?: string;
  /** Names of the fields that changed. */
  fields?: string[];
  prNumber?: number;
  /** What submitting a content type did, or what a refresh found the pull request had become. */
  outcome?: (typeof OUTCOMES)[number];
  /** The admin confirmed that entries would disappear from the site. */
  confirmedRemovals?: boolean;
  /** Writes no entry. For a request that turned out to change nothing. */
  skip?: boolean;
}

type AuditedHandler = (req: AuthedRequest, res: Response, audit: AuditDetails) => unknown;

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FIELD_NAME_RE = /^[a-z_]{1,40}$/;
const MAX_SLUG_LENGTH = 200;

/** Copies known keys one by one, so nothing else can reach the table even if a caller passes it. */
export function auditMetadata(status: number, details: AuditDetails): Record<string, unknown> {
  const { slug, fields, prNumber, outcome, confirmedRemovals } = details;
  const metadata: Record<string, unknown> = { status };
  if (typeof slug === "string" && slug.length <= MAX_SLUG_LENGTH && isSlug(slug)) metadata.slug = slug;
  if (Array.isArray(fields)) metadata.fields = fields.filter((name) => FIELD_NAME_RE.test(name));
  if (Number.isInteger(prNumber)) metadata.prNumber = prNumber;
  if (outcome && OUTCOMES.includes(outcome)) metadata.outcome = outcome;
  if (confirmedRemovals === true) metadata.confirmedRemovals = true;
  return metadata;
}

/** Names of the given fields whose value differs between two versions of a row. */
export function changedFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: string[]
): string[] {
  return fields.filter((name) => JSON.stringify(before[name] ?? null) !== JSON.stringify(after[name] ?? null));
}

/** Never throws: a missing entry must not turn a finished action into an error. */
async function writeEntry(entry: Record<string, unknown>): Promise<void> {
  try {
    const { error } = await supabase.from("admin_audit_log").insert(entry);
    // Not the whole error: Postgres may quote the rejected row in its details.
    if (error) console.error("Audit log write failed:", entry.action, entry.request_id, error.code, error.message);
  } catch (err) {
    console.error("Audit log write failed:", entry.action, entry.request_id, err);
  }
}

/**
 * Wraps a route handler so that every request reaching it leaves one entry,
 * success or not, unless the handler sets `skip`. The entry is written after the handler has answered, so it
 * neither delays nor changes the response.
 */
export function audited(
  action: AuditAction,
  entityType: string | null | ((req: AuthedRequest) => string | null),
  handler: AuditedHandler
): RequestHandler {
  return async (req: AuthedRequest, res, next) => {
    const requestId = randomUUID();
    res.setHeader("X-Request-Id", requestId);
    const details: AuditDetails = {};
    let status = 500;
    try {
      await handler(req, res, details);
      status = res.statusCode;
    } catch (err) {
      next(err);
    }

    if (details.skip) return;
    const routeId = req.params.id;
    await writeEntry({
      actor: req.user?.username ?? details.actor ?? null,
      action,
      entity_type: typeof entityType === "function" ? entityType(req) : entityType,
      entity_id: details.entityId ?? (routeId && UUID_RE.test(routeId) ? routeId : null),
      result: status < 400 ? "success" : "failure",
      metadata: auditMetadata(status, details),
      request_id: requestId,
    });
  };
}
