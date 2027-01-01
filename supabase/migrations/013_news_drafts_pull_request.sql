-- Migration: 013_news_drafts_pull_request
-- Created: 2027-01-01
-- Description: remember which pull request approving a draft opened, so the
-- draft list in /admin can link to it. Null for earlier approvals and for
-- drafts the weekly workflow publishes itself. Safe to run again.

alter table public.news_drafts
  add column if not exists pr_number integer,
  add column if not exists pr_url    text;
