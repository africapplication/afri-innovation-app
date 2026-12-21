# LOT PROMOTIONS 2027
1. Exécuter `database/v25_promotions.sql` dans Supabase > SQL Editor (colonnes is_promotion, promo_ends_at, promo_details).
2. Admin > Publications : case « Publication de promotion », date de fin et informations facultatives. Une promotion n'apparaît plus dans Réalisations.
3. Client, accueil : l'en-tête est réduit et le bandeau PROMOTION (album qui défile, points, fiche détaillée au toucher) s'affiche dessous. Sans promotion active, l'accueil est inchangé.
4. Services : aucun prix inventé ; l'admin renseigne base_price quand il veut ouvrir la commande directe.
Caches : client afric-v3-compact-2027g, admin afric-admin-v3.5-promo. Reconstruire : npm run build.
