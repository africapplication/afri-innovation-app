-- V27 : notifications push (Firebase) — jetons des appareils. Idempotent.
-- La table n'a aucune politique : seuls les deux appels ci-dessous (utilisateur connecté) et la fonction serveur y accèdent.
create table if not exists public.device_tokens (
  token      text primary key check (char_length(token) between 20 and 4096),
  user_id    uuid not null references auth.users(id) on delete cascade,
  app        text not null check (app in ('client','admin')),
  off_cats   text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create index if not exists device_tokens_user_idx on public.device_tokens (user_id);
create index if not exists device_tokens_app_idx on public.device_tokens (app);
alter table public.device_tokens enable row level security;

-- Enregistre (ou rattache à l'utilisateur connecté) le jeton de CE téléphone, avec les catégories qu'il a désactivées.
create or replace function public.register_device_token(p_token text, p_app text, p_off text[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  insert into public.device_tokens (token, user_id, app, off_cats, updated_at)
  values (p_token, auth.uid(), p_app, coalesce(p_off, '{}'), now())
  on conflict (token) do update set user_id = excluded.user_id, app = excluded.app, off_cats = excluded.off_cats, updated_at = now();
end $$;

-- À la déconnexion : ce téléphone ne reçoit plus les notifications de ce compte.
create or replace function public.unregister_device_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.device_tokens where token = p_token and user_id = auth.uid();
end $$;

revoke all on function public.register_device_token(text, text, text[]) from public, anon;
revoke all on function public.unregister_device_token(text) from public, anon;
grant execute on function public.register_device_token(text, text, text[]) to authenticated;
grant execute on function public.unregister_device_token(text) to authenticated;
