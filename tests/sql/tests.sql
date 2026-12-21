\set ON_ERROR_STOP on
create function public.check_that(ok boolean, label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'ÉCHEC : %', label; end if; raise notice 'OK : %', label; end $$;
grant execute on function public.check_that(boolean, text) to authenticated;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000001','boss@t.ne'),('00000000-0000-0000-0000-000000000002','emp@t.ne'),('00000000-0000-0000-0000-000000000003','client@t.ne'),('00000000-0000-0000-0000-000000000004','autre@t.ne');
insert into public.admins(user_id,role,active) values ('00000000-0000-0000-0000-000000000001','super_admin',true),('00000000-0000-0000-0000-000000000002','employee',true);

-- Devis : total calculé par la base
insert into public.quotes(id,customer_name,discount,delivery_fee) values ('10000000-0000-0000-0000-000000000001','Moussa',500,1000);
insert into public.quote_items(quote_id,label,quantity,unit_price) values ('10000000-0000-0000-0000-000000000001','Tee-shirt',3,2000);
select check_that((select total = 6500 from public.quotes), 'devis : sous-total - remise + livraison');

-- Paiements : seul un paiement validé compte
update public.settings set value='[{"id":"cash","enabled":true},{"id":"flooz","enabled":true}]' where key='payment_methods';
insert into public.orders(id,client_id) values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003');
insert into public.order_items(order_id,label,quantity,unit_price) values ('20000000-0000-0000-0000-000000000001','Tasse',2,2500);
insert into public.payments(order_id,amount,method,status) values ('20000000-0000-0000-0000-000000000001',1000,'flooz','pending');
select check_that((select amount_paid = 0 from public.orders), 'paiement en attente non compté');
select check_that((select count(*) > 0 from public.notifications where audience='staff' and kind='payment'), 'équipe prévenue du paiement mobile');
update public.payments set status='validated';
select check_that((select amount_paid = 1000 from public.orders), 'paiement validé compté');

-- Stock
insert into public.products(id,name,sale_price,track_stock) values ('30000000-0000-0000-0000-000000000001','Waki',5000,true);
insert into public.stock_movements(product_id,delta,reason) values ('30000000-0000-0000-0000-000000000001',20,'purchase');
select check_that((select stock_qty = 20 from public.products where id='30000000-0000-0000-0000-000000000001'), 'entrée de stock +20');

-- Permissions
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000004';
select check_that((select count(*) = 0 from public.orders), 'un client ne voit pas les commandes d’autrui');
select check_that((select count(*) = 0 from public.payments), 'un client ne voit pas les paiements d’autrui');
set test.uid = '00000000-0000-0000-0000-000000000003';
select check_that((select count(*) = 1 from public.orders), 'un client voit sa commande');
update public.orders set status='delivered';
select check_that((select status <> 'delivered' from public.orders), 'un client ne change pas le statut');
set test.uid = '00000000-0000-0000-0000-000000000002';
select check_that((select count(*) = 1 from public.orders), 'l’employé voit les commandes');
do $$ begin
  insert into public.expenses(label,amount) values ('x',1); raise exception 'ÉCHEC : employé a créé une dépense';
exception when insufficient_privilege then raise notice 'OK : dépense refusée à l’employé'; end $$;
update public.products set sale_price = 1;
select check_that((select count(*) = 0 from public.products where sale_price = 1), 'l’employé ne modifie pas les prix');
reset role;
do $$ begin
  update public.admins set active = false where role='super_admin'; raise exception 'ÉCHEC : dernier super administrateur désactivé';
exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; raise notice 'OK : dernier super administrateur protégé'; end $$;
select check_that(public.has_admin() and exists (select 1 from public.first_admin_lock), 'premier administrateur verrouillé');

-- V28 : gestion des employés
insert into auth.users(id,email) values ('00000000-0000-0000-0000-000000000007','nouveau@t.ne') on conflict do nothing;
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000002';   -- employé
do $$ begin perform public.promote_to_staff('nouveau@t.ne','employee'); raise exception 'ÉCHEC : employé a ajouté un membre';
exception when insufficient_privilege then raise notice 'OK : un employé ne peut pas ajouter de membre'; end $$;
do $$ begin perform public.remove_staff('00000000-0000-0000-0000-000000000001'); raise exception 'ÉCHEC : employé a retiré le patron';
exception when insufficient_privilege then raise notice 'OK : un employé ne peut pas retirer un membre'; end $$;
set test.uid = '00000000-0000-0000-0000-000000000001';   -- super administrateur
select public.promote_to_staff('Nouveau@T.ne ','employee');
select check_that((select role = 'employee' and active from public.admins where user_id = '00000000-0000-0000-0000-000000000007'), 'ajout d’un employé par e-mail (casse et espaces ignorés)');
select check_that((select count(*) = 3 from public.staff_members) and (select email = 'nouveau@t.ne' from public.staff_members where id = '00000000-0000-0000-0000-000000000007'), 'annuaire de l’équipe avec e-mail');
do $$ begin perform public.promote_to_staff('inconnu@t.ne','employee'); raise exception 'ÉCHEC : e-mail inconnu accepté';
exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; raise notice 'OK : e-mail sans compte refusé'; end $$;
select public.set_staff_role('00000000-0000-0000-0000-000000000007','admin');
select check_that((select role = 'admin' from public.admins where user_id = '00000000-0000-0000-0000-000000000007'), 'changement de rôle');
select public.set_staff_active('00000000-0000-0000-0000-000000000007', false);
select check_that((select not active from public.admins where user_id = '00000000-0000-0000-0000-000000000007'), 'désactivation d’un employé');
do $$ begin perform public.set_staff_role('00000000-0000-0000-0000-000000000001','employee'); raise exception 'ÉCHEC : auto-rétrogradation';
exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; raise notice 'OK : pas d’auto-rétrogradation'; end $$;
do $$ begin perform public.remove_staff('00000000-0000-0000-0000-000000000001'); raise exception 'ÉCHEC : auto-retrait';
exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; raise notice 'OK : pas d’auto-retrait'; end $$;
select public.remove_staff('00000000-0000-0000-0000-000000000007');
select check_that(not exists (select 1 from public.admins where user_id = '00000000-0000-0000-0000-000000000007') , 'retrait de l’équipe : plus de rôle');
set test.uid = '00000000-0000-0000-0000-000000000003';   -- client
do $$ begin perform public.promote_to_staff('nouveau@t.ne','admin'); raise exception 'ÉCHEC : client a promu un compte';
exception when insufficient_privilege then raise notice 'OK : un client ne peut pas ajouter de membre'; end $$;
select check_that((select count(*) = 0 from public.staff_members), 'un client ne voit pas l’équipe');
reset role;
select check_that(exists (select 1 from auth.users where id = '00000000-0000-0000-0000-000000000007') and exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-000000000007'), 'retrait de l’équipe : compte et profil conservés');
