-- Migration: 012_publication_type_oral
-- Created: 2026-12-31
-- Description: allow 'Oral Presentation' in content_publications.pub_type
-- (004_content.sql omitted it, but the admin and server lists offer it).
-- Safe to run again, or after the constraint was already changed by hand.

alter table public.content_publications
  drop constraint if exists content_publications_pub_type_check,
  add constraint content_publications_pub_type_check
    check (pub_type in (
      'Journal Article', 'Conference Paper', 'Full Paper', 'Poster',
      'Workshop Paper', 'Oral Presentation', 'Preprint', 'Research Note'));
