# AFRIC INNOVATION — Étape 9 V5

## Administration : formulaires CRUD complémentaires
Ajout de formulaires de création et de modification pour les modules suivants :
- Produits : création, modification du nom/prix/unité/seuil d'alerte, activation/désactivation.
- Services : création, modification du descriptif/prix/unité, activation/désactivation.
- Réalisations : création, modification du titre/catégorie/description, publication/dépublication.
- Fournisseurs : création, modification du nom/téléphone, activation/désactivation.
- Promotions : création avec code, type, valeur et minimum de commande, activation/désactivation.
- Dépenses : saisie du libellé, catégorie, montant, date et notes.

## Sécurité et limites
- Les colonnes et contraintes utilisées ont été recoupées avec `database/schema.sql`.
- Les opérations restent soumises aux politiques RLS et aux permissions existantes.
- Aucun script SQL n'a été ajouté, exécuté ou modifié.
- Aucun envoi de fichier image n'est inclus dans cette étape : le stockage doit être vérifié séparément avant de proposer un téléversement.
- Les suppressions définitives ne sont pas proposées pour les objets commerciaux ; les éléments publiables sont désactivés ou dépubliés pour préserver l'historique.
- Les promotions créées commencent sans dates de validité ni plafond d'utilisation. Compléter ces paramètres pourra faire l'objet d'une prochaine amélioration.

## Vérifications
- Vérification syntaxique des fichiers JavaScript modifiés avec `node --check`.
- La compilation Android, les politiques RLS réelles et les opérations sur le projet Supabase ne peuvent pas être validées hors de l'environnement connecté.
- Effectuer les tests avec un compte administrateur autorisé avant publication.
