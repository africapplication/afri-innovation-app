-- AFRIC INNOVATION V25 — publications de promotion (affichées en haut de l'accueil, hors « Réalisations »)
-- À exécuter une seule fois dans Supabase > SQL Editor.
alter table public.achievements
  add column if not exists is_promotion boolean not null default false,
  add column if not exists promo_ends_at timestamptz,
  add column if not exists promo_details text;
create index if not exists achievements_promotion_idx on public.achievements (is_promotion, published) where is_promotion;
comment on column public.achievements.is_promotion is 'Publication de promotion : affichée en haut de l’accueil, absente de la galerie Réalisations.';
comment on column public.achievements.promo_ends_at is 'Fin de la promotion (facultatif). Passé cette date, la promotion disparaît de l’accueil.';
comment on column public.achievements.promo_details is 'Informations de la promotion : prix, conditions, contact…';
