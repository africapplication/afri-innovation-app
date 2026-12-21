-- =====================================================================
-- V28 — GESTION DES EMPLOYÉS (module « Équipe » de l'administration)
-- Idempotent. À exécuter dans Supabase > SQL Editor, APRÈS schema.sql / policies.sql / seed.sql.
-- Aucune donnée n'est modifiée, aucun mot de passe n'est créé : l'employé crée son propre compte,
-- le super administrateur lui donne ensuite un rôle (fonction promote_to_staff, déjà existante).
-- =====================================================================

-- Annuaire du personnel : nom, e-mail et téléphone viennent du profil.
-- security_invoker : la vue applique les droits de la personne connectée (table « admins » :
-- module « admins » en lecture ; table « profiles » : module « clients » en lecture).
-- Un rôle sans accès aux profils voit donc l'équipe sans les noms (jamais plus que ses droits).
create or replace view public.staff_members with (security_invoker = on) as
  select a.user_id as id, a.user_id, a.role, a.active, a.created_at,
         p.full_name, p.email, p.phone
  from public.admins a
  left join public.profiles p on p.id = a.user_id;
revoke all on public.staff_members from anon;
grant select on public.staff_members to authenticated;

-- Changement de rôle : super administrateur uniquement ; le dernier super administrateur reste protégé
-- (trigger admins_guard). Un compte ne peut pas modifier son propre rôle (évite l'auto-rétrogradation par erreur).
create or replace function public.set_staff_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.staff_role() is distinct from 'super_admin' then raise exception 'Réservé au super administrateur.' using errcode = '42501'; end if;
  if p_role not in ('super_admin','admin','employee') then raise exception 'Rôle invalide.'; end if;
  if p_user = auth.uid() then raise exception 'Vous ne pouvez pas modifier votre propre rôle.'; end if;
  update public.admins set role = p_role where user_id = p_user;
  if not found then raise exception 'Membre introuvable dans l’équipe.'; end if;
end $$;

-- Activation / désactivation (l'accès est coupé immédiatement : staff_role() ne renvoie plus rien).
create or replace function public.set_staff_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.staff_role() is distinct from 'super_admin' then raise exception 'Réservé au super administrateur.' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'Vous ne pouvez pas désactiver votre propre compte.'; end if;
  update public.admins set active = coalesce(p_active, false) where user_id = p_user;
  if not found then raise exception 'Membre introuvable dans l’équipe.'; end if;
end $$;

-- Retrait de l'équipe : la personne redevient un simple client (son compte et ses commandes sont conservés).
create or replace function public.remove_staff(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.staff_role() is distinct from 'super_admin' then raise exception 'Réservé au super administrateur.' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'Vous ne pouvez pas vous retirer vous-même de l’équipe.'; end if;
  delete from public.admins where user_id = p_user;
  if not found then raise exception 'Membre introuvable dans l’équipe.'; end if;
end $$;

revoke all on function public.set_staff_role(uuid, text), public.set_staff_active(uuid, boolean), public.remove_staff(uuid) from public, anon;
grant execute on function public.set_staff_role(uuid, text), public.set_staff_active(uuid, boolean), public.remove_staff(uuid) to authenticated;
-- promote_to_staff (ajout par e-mail) : même verrouillage, rappelé ici par prudence.
revoke all on function public.promote_to_staff(text, text) from public, anon;
grant execute on function public.promote_to_staff(text, text) to authenticated;
