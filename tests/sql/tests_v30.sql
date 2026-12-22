-- Tests du LOT 1 (PostgreSQL LOCAL uniquement). Lancés par : sh tests/run_v30_tests.sh
\set ON_ERROR_STOP on
create function public.ok(b boolean, label text) returns void language plpgsql as $$
begin if b is not true then raise exception 'ÉCHEC : %', label; end if; raise notice 'OK : %', label; end $$;
create function public.refused(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'OK : % — refusé (%)', label, sqlerrm; return; end;
  raise exception 'ÉCHEC : % aurait dû être refusé', label;
end $$;
grant execute on function public.ok(boolean,text), public.refused(text,text) to authenticated;

insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','chef@t.ne'),('00000000-0000-0000-0000-00000000000c','cli@t.ne');
insert into public.admins(user_id,role,active) values ('00000000-0000-0000-0000-00000000000a','super_admin',true);
insert into public.products(id,name,sale_price,track_stock) values ('30000000-0000-0000-0000-00000000000a','Mug',5000,true);
insert into public.stock_movements(product_id,delta,reason) values ('30000000-0000-0000-0000-00000000000a',50,'purchase');
insert into public.services(id,name,slug,base_price) values ('40000000-0000-0000-0000-00000000000a','Flyer test','flyer-test',1000);
insert into public.addresses(id,user_id,label,recipient,phone,city,details) values ('50000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-00000000000c','Maison','Awa','90000000','Niamey','Rue 1');

-- Commandes passées AVANT la migration (données existantes)
create table public.t(k text primary key, id uuid);
grant select, insert on public.t to authenticated;
set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000c';
insert into t values ('old_shop', public.create_order_v106('[{"type":"product","id":"30000000-0000-0000-0000-00000000000a","quantity":1}]','pickup'));
insert into t values ('old_done', public.create_order_v106('[{"type":"product","id":"30000000-0000-0000-0000-00000000000a","quantity":1}]','pickup'));
insert into t values ('old_svc', public.create_order_v106('[{"type":"service","id":"40000000-0000-0000-0000-00000000000a","quantity":1}]','pickup'));
insert into t values ('old_mix', public.create_order_v106('[{"type":"product","id":"30000000-0000-0000-0000-00000000000a","quantity":1},{"type":"service","id":"40000000-0000-0000-0000-00000000000a","quantity":1}]','pickup'));
set test.uid = '00000000-0000-0000-0000-00000000000a';
update public.orders set status='delivered' where id=(select id from t where k='old_done');
reset role;
create table public.snap as select id,status,total,updated_at from public.orders;
create table public.snapn as select (select count(*) from public.notifications) n, (select count(*) from public.activity_logs) a;

\i database/v30_circuit_boutique.sql
\i database/v30_circuit_boutique.sql

select ok((select circuit='shop' from orders where id=(select id from t where k='old_shop')), 'commande produit existante classée boutique');
select ok((select circuit='shop' and status='delivered' from orders where id=(select id from t where k='old_done')), 'commande boutique clôturée conservée');
select ok((select circuit='service' from orders where id=(select id from t where k='old_svc')), 'service inchangé');
select ok((select circuit='service' from orders where id=(select id from t where k='old_mix')), 'panier mixte = circuit service');
select ok(not exists(select 1 from snap s join orders o using(id) where (s.status,s.total,s.updated_at) is distinct from (o.status,o.total,o.updated_at)), 'statuts, totaux et dates intacts');
select ok((select n=(select count(*) from notifications) and a=(select count(*) from activity_logs) from snapn), 'aucune notification ni ligne de journal ajoutée');

set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000c';
insert into t values ('liv', public.create_order_v106('[{"type":"product","id":"30000000-0000-0000-0000-00000000000a","quantity":2}]','delivery','50000000-0000-0000-0000-00000000000a'));
insert into t values ('ret', public.create_order_v106('[{"type":"product","id":"30000000-0000-0000-0000-00000000000a","quantity":1}]','pickup'));
insert into t values ('liv2', public.create_order_v106('[{"type":"product","id":"30000000-0000-0000-0000-00000000000a","quantity":1}]','delivery','50000000-0000-0000-0000-00000000000a'));
select ok((select circuit='shop' and status='pending' from orders where id=(select id from t where k='liv')), 'nouvelle commande boutique');
update orders set status='delivered', circuit='service';
select ok((select status='pending' and circuit='shop' from orders where id=(select id from t where k='liv')), 'RLS : le client ne change ni statut ni circuit');

set test.uid = '00000000-0000-0000-0000-00000000000a';
-- Livraison
select refused($$update deliveries set status='in_transit' where order_id=(select id from t where k='liv2')$$, 'expédier une commande non confirmée');
update orders set status='confirmed' where id=(select id from t where k='liv');
update orders set status='in_production' where id=(select id from t where k='liv');
select refused($$update orders set status='ready' where id=(select id from t where k='liv')$$, '« prête à récupérer » sur une livraison');
update orders set status='shipping' where id=(select id from t where k='liv');
select ok((select status='in_transit' from deliveries where order_id=(select id from t where k='liv')), 'expédier met la livraison « en route »');
select refused($$update orders set status='in_production' where id=(select id from t where k='liv')$$, 'retour en arrière');
update orders set status='delivered' where id=(select id from t where k='liv');
select ok((select status='delivered' and delivered_at is not null from deliveries where order_id=(select id from t where k='liv')), 'clôture : livraison « livrée »');
-- Synchronisation depuis le module Livraisons
update orders set status='confirmed' where id=(select id from t where k='liv2');
update deliveries set status='in_transit' where order_id=(select id from t where k='liv2');
select ok((select status='shipping' from orders where id=(select id from t where k='liv2')), 'module Livraisons → commande « en cours de livraison »');
update deliveries set status='delivered' where order_id=(select id from t where k='liv2');
select ok((select status='delivered' from orders where id=(select id from t where k='liv2')), 'module Livraisons → commande livrée');
-- Retrait
update orders set status='confirmed' where id=(select id from t where k='ret');
select refused($$update orders set status='shipping' where id=(select id from t where k='ret')$$, 'expédition d’un retrait en boutique');
update orders set status='ready' where id=(select id from t where k='ret');
update orders set status='delivered' where id=(select id from t where k='ret');
-- Services : parcours inchangé
select refused($$update orders set status='shipping' where id=(select id from t where k='old_svc')$$, 'statut boutique sur un service');
update orders set status='confirmed' where id=(select id from t where k='old_svc');
update orders set status='in_production' where id=(select id from t where k='old_svc');
update orders set status='ready' where id=(select id from t where k='old_svc');
update orders set status='delivered' where id=(select id from t where k='old_svc');
select ok(true, 'parcours service complet');
-- Stock : annulation d'une commande expédiée
update orders set status='confirmed' where id=(select id from t where k='old_shop');
reset role; create table public.st as select stock_qty q from products where id='30000000-0000-0000-0000-00000000000a'; set role authenticated;
update orders set status='cancelled' where id=(select id from t where k='old_shop');
reset role;
select ok((select stock_qty = (select q+1 from st) from products where id='30000000-0000-0000-0000-00000000000a'), 'annulation : stock restitué');
select ok(exists(select 1 from notifications where body like '%prête à être récupérée.') and exists(select 1 from notifications where body like '%récupérée à la boutique.') and exists(select 1 from notifications where body like '%en cours de livraison.'), 'notifications avec les libellés boutique');
select ok((select count(*) from notifications where user_id='00000000-0000-0000-0000-00000000000c' and body='Votre commande est en cours de livraison.' and title like 'Livraison %')=0, 'pas de double notification d’expédition');
-- Commande comptoir et devis converti
set role authenticated;
insert into orders(id,customer_name) values ('60000000-0000-0000-0000-00000000000a','Comptoir');
insert into order_items(order_id,product_id,label,quantity,unit_price) values ('60000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-00000000000a','Mug',1,5000);
select ok((select circuit='shop' from orders where id='60000000-0000-0000-0000-00000000000a'), 'commande comptoir de produits = boutique');
insert into order_items(order_id,label,quantity,unit_price) values ('60000000-0000-0000-0000-00000000000a','Gravure',1,500);
select ok((select circuit='service' from orders where id='60000000-0000-0000-0000-00000000000a'), 'ajout d’une ligne libre = service');
reset role;
select ok((select count(*)=0 from pg_tables where schemaname='public' and not rowsecurity and tablename not in ('t','snap','snapn','st')), 'RLS toujours active partout');
select ok(not has_function_privilege('anon','public.order_flow_label(text,text,text)','execute') and not has_function_privilege('authenticated','public.deliveries_sync_order()','execute'), 'nouvelles fonctions non exposées');

\i database/v30_annulation.sql
select ok(not exists(select 1 from orders where status='shipping'), 'script d’annulation exécutable');
\i database/v30_circuit_boutique.sql
