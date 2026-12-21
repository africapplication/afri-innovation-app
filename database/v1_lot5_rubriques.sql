-- LOT 5 : garantit la présence du réglage des images de rubriques. Idempotent.
insert into public.settings (key, value, is_public) values ('tile_images', '{}'::jsonb, true) on conflict (key) do nothing;
