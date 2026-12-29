-- V31 : acompte, livraison payante, suppression des comptes. Supabase > SQL Editor > Run (après v30).
begin;
create or replace function public.orders_payment_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'pending' and new.status not in ('pending','cancelled') then
    if new.delivery_mode = 'delivery' and new.delivery_fee <= 0 then
      raise exception 'Fixez d’abord les frais de livraison (bouton Livraison).';
    end if;
    if new.circuit = 'shop' and new.delivery_mode = 'delivery' and new.amount_paid < new.total then
      raise exception 'Produits à livrer : paiement total requis (% FCFA).', new.total;
    end if;
    if new.circuit = 'service' and new.amount_paid < ceil(new.total / 2.0) then
      raise exception 'Service : acompte de 50 %% requis (% FCFA).', ceil(new.total / 2.0);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists zz_payment_rules on public.orders;
create trigger zz_payment_rules before update on public.orders for each row execute function public.orders_payment_rules();

-- La demande de paiement mobile d'un service porte sur la moitié.
create or replace function public.payments_deposit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and new.note like 'Demande de paiement mobile créée par le client%'
     and exists (select 1 from public.orders o where o.id = new.order_id and o.circuit = 'service') then
    new.amount := ceil(new.amount / 2.0);
  end if;
  return new;
end $$;
drop trigger if exists zz_payments_deposit on public.payments;
create trigger zz_payments_deposit before insert on public.payments for each row execute function public.payments_deposit();

-- Suppression de compte : les documents sont conservés mais détachés du client.
create or replace function public.keep_unlinked() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.client_id::text = current_setting('afric.purge', true) then new.client_id := null; end if;
  return new;
end $$;

create or replace function public.profiles_unlink() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  perform set_config('afric.purge', old.id::text, true);
  for v in select c.conrelid::regclass as t, a.attname as col from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and c.confdeltype in ('r','a') and not a.attnotnull
  loop
    execute format('update %s set %I = null where %I = $1', v.t, v.col, v.col) using old.id;
  end loop;
  return old;
end $$;
drop trigger if exists profiles_unlink on public.profiles;
create trigger profiles_unlink before delete on public.profiles for each row execute function public.profiles_unlink();

do $$ declare v record; begin
  for v in select c.conrelid::regclass as t from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and c.confdeltype in ('r','a') and a.attname = 'client_id'
  loop
    execute format('drop trigger if exists zz_keep_unlinked on %s', v.t);
    execute format('create trigger zz_keep_unlinked before update on %s for each row execute function public.keep_unlinked()', v.t);
  end loop;
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentification requise.'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
commit;
