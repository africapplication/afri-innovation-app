# V9 — Gestion avancée des photos et publications

## Fonctionnalités
- Nouvelle rubrique « Médiathèque » dans le menu Catalogue de l'administration.
- Consultation des photos des réalisations, services et produits.
- Téléversement ou remplacement depuis le sélecteur de fichiers du téléphone.
- Compression locale en WebP : largeur/hauteur contenue dans 1 800 px, qualité 82 %, maximum 3 Mo après compression.
- Synchronisation des chemins d'image dans les colonnes `image_path` et, pour les réalisations, `images`.
- Suppression d'une photo sans supprimer son contenu ; suppression d'une réalisation avec confirmation.
- Modification du titre, de la catégorie, de la description et de la publication des réalisations.
- Contrôle des droits existants par module (services, produits, réalisations).

## Supabase
La V9 réutilise le bucket `public-media` et les politiques Storage déjà présents dans `database/parts/policies_03.sql`. Elle ne nécessite aucune migration SQL si le schéma V7/V8 a été installé comme fourni.
Les dossiers utilisés sont `services/{id}/`, `products/{id}/` et `achievements/{id}/`. Le bucket doit autoriser les formats d'images en entrée (JPG/PNG/WebP) et conserver la limite de 3 Mo pour les fichiers stockés. Les fichiers sont convertis en WebP avant téléversement.

## Vérifications à effectuer
1. Connectez-vous avec un compte ayant les droits de lecture et d'écriture du module concerné.
2. Ouvrez Catalogue → Médiathèque.
3. Ajoutez une photo depuis le téléphone à un service, un produit et une réalisation.
4. Vérifiez l'affichage public dans les pages correspondantes.
5. Remplacez une photo, puis supprimez-la : le contenu doit rester présent.
6. Vérifiez qu'un compte sans droit d'écriture ne voit pas les commandes de téléversement.
7. Testez avec un fichier image volumineux et vérifiez la compression avant envoi.

## Sécurité et limites
- Aucune clé `service_role` n'est utilisée.
- Les autorisations Storage et base restent contrôlées par Supabase RLS.
- La médiathèque affiche jusqu'à 100 enregistrements par module.
- Les réalisations peuvent être modifiées/supprimées depuis la médiathèque. Les services et produits reçoivent leurs photos depuis celle-ci ; leurs autres champs continuent d'être gérés dans leurs modules respectifs.
