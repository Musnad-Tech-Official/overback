-- Candidate only: existing catalog RLS controls read/management access.
-- No categories are auto-enabled, and existing grants remain unchanged.
alter table public.catalog_categories add column comparison_enabled boolean not null default false;
grant insert(comparison_enabled),update(comparison_enabled) on public.catalog_categories to authenticated;
