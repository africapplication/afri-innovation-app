-- AFRIC INNOVATION V10 — publications professionnelles
-- À exécuter une seule fois dans Supabase SQL Editor.
alter table public.achievements add column if not exists scheduled_at timestamptz, add column if not exists is_featured boolean not null default false;
create index if not exists achievements_publication_schedule_idx on public.achievements (published, scheduled_at);
create index if not exists achievements_featured_idx on public.achievements (is_featured, sort_order) where published = true;
comment on column public.achievements.scheduled_at is 'Date/heure de publication prévue. Si future, le contenu reste masqué jusqu’à cette date.';
comment on column public.achievements.is_featured is 'Mettre cette réalisation en avant dans la galerie publique.';
