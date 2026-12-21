# AFRIC INNOVATION V10.9.1 — Administration visuelle et images boutique

## Améliorations
- Nouvelle hiérarchie typographique de l'administration avec Inter pour le texte et Manrope pour les titres.
- Espacements, cartes, formulaires, boutons, navigation « Plus » et icônes harmonisés.
- Menu de navigation mobile amélioré : grille plus lisible, recherche, zones tactiles et feuille défilante.
- Formulaire de création produit : sélection multiple de photos, aperçu avant envoi et téléversement direct dans le bucket Supabase `public-media`.
- Compression des images en WebP, largeur maximale 1 800 px, qualité 82 %, limite de 3 Mo par image.
- Les chemins sont enregistrés dans `products.images` et `products.image_path` afin que la boutique et la fiche produit client puissent afficher la galerie.
- La médiathèque existante conserve la possibilité d'ajouter plusieurs photos aux produits déjà créés.

## Installation
Aucune migration SQL supplémentaire n'est nécessaire si les migrations V10.7 et V10.9 ont déjà été exécutées et si le bucket `public-media` existe avec les politiques de stockage V10.9.

## Utilisation
1. Ouvrir Administration > Boutique / Produits.
2. Cliquer sur « Nouveau produit ».
3. Dans « Photos du produit », choisir une ou plusieurs images.
4. Vérifier les miniatures, compléter les informations, puis enregistrer.
5. Pour les produits déjà existants, utiliser « Gérer les photos » ou Administration > Médiathèque > Produits.

Si le téléversement échoue, vérifier les droits `products.write`, le bucket `public-media` et les politiques de stockage.
