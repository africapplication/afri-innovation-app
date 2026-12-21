-- V24 : le client peut supprimer SES notifications (bouton corbeille de la page « Détail de la notification »).
-- À exécuter une fois dans Supabase > SQL Editor. Peut être relancé sans risque.
-- (Le personnel peut déjà supprimer via la politique staff_delete ; le déclencheur notifications_guard ne concerne que les modifications.)
drop policy if exists own_delete on public.notifications;
create policy own_delete on public.notifications for delete to authenticated
  using (audience = 'user' and user_id = (select auth.uid()));
