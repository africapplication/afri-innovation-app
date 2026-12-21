#!/bin/sh
# Sauvegarde de la base. SUPABASE_DB_URL = chaîne de connexion (Supabase > Connect). Ne jamais la publier.
set -e
: "${SUPABASE_DB_URL:?Définissez SUPABASE_DB_URL}"
DIR="${DOSSIER:-$HOME/sauvegardes-afric}"; mkdir -p "$DIR"; umask 077
F="$DIR/afric-$(date +%Y-%m-%d-%H%M).dump"
pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --file="$F"
find "$DIR" -name 'afric-*.dump' -mtime +30 -delete
echo "Sauvegarde créée : $F"
