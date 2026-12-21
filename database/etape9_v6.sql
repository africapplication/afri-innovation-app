-- V6 : vérification des factures et reçus par QR code (additif, réexécutable)
alter table public.invoices add column if not exists verify_code uuid not null default gen_random_uuid();
alter table public.receipts add column if not exists verify_code uuid not null default gen_random_uuid();
create unique index if not exists invoices_verify_idx on public.invoices (verify_code);
create unique index if not exists receipts_verify_idx on public.receipts (verify_code);

create or replace function public.verify_document(p_code uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('type', 'Facture', 'number', number, 'date', issue_date, 'amount', total, 'status', status)
    from public.invoices where verify_code = p_code
  union all
  select jsonb_build_object('type', 'Reçu', 'number', number, 'date', issued_at::date, 'amount', amount, 'status', status)
    from public.receipts where verify_code = p_code
  limit 1
$$;
revoke all on function public.verify_document(uuid) from public;
grant execute on function public.verify_document(uuid) to anon, authenticated;
