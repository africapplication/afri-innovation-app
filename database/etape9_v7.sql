-- V7 : troisième numéro (factures et reçus)
update public.settings set value = jsonb_set(value, '{phones}', '["90 74 51 58","88 80 00 05","89 38 66 01"]'::jsonb) where key = 'company';
