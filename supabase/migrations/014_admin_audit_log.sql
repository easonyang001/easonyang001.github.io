-- Migration: 014_admin_audit_log
-- Created: 2027-01-01
-- Description: one row per admin action (sign-in, content changes, News
-- review, image deletion), written by server/src/audit.ts. Never stores
-- content bodies, credentials or the username typed in a failed sign-in.
-- Safe to run again.

create table if not exists public.admin_audit_log (
  id          uuid primary key default gen_random_uuid(),
  at          timestamptz not null default now(),
  actor       text,
  -- Username of the signed-in admin; null for a failed sign-in.

  action      text not null,
  -- The AuditAction type in server/src/audit.ts. Deliberately no check: a new
  -- action must not need a migration before it can be recorded.

  entity_type text,
  -- news | projects | people | publications | news_draft | image
  entity_id   text,
  -- Row id, or the storage path of an image. Not a foreign key: the record
  -- outlives what it describes.

  result      text not null check (result in ('success', 'failure')),
  metadata    jsonb not null default '{}'::jsonb
                check (jsonb_typeof(metadata) = 'object'),
  -- HTTP status, slug, names of changed fields, pull request number.

  request_id  uuid not null
  -- Also sent to the browser as X-Request-Id.
);

create index if not exists admin_audit_log_at_idx on public.admin_audit_log (at desc);

-- RLS: no policy, so anon and authenticated get nothing. The backend uses the
-- service_role key, which bypasses RLS; it may add and read rows but not
-- change or delete them.

alter table public.admin_audit_log enable row level security;

revoke all on public.admin_audit_log from anon, authenticated, service_role;
grant select, insert on public.admin_audit_log to service_role;
