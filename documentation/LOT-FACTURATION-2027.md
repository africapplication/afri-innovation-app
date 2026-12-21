# LOT Facturation 2027 — amélioration du générateur PDF

## Inclus
- Fenêtre de génération plus claire avec résumé de la facture/reçu.
- Formats A4, ticket 80 mm et ticket 58 mm conservés.
- Informations client complémentaires lorsqu’elles existent (téléphone, e-mail, adresse).
- Référence de la commande, date d’échéance et notes de facture lorsqu’elles existent.
- Affichage du montant déjà réglé et du solde restant, calculés depuis la commande liée.
- QR de vérification en ligne si `PUBLIC_SITE_URL` est renseignée ; sinon, QR contenant les références et le code de vérification, également imprimé en clair.
- Archivage cloud A4 conservé, avec message de résultat explicite.
- Cache du service worker administrateur renouvelé pour charger la nouvelle version du générateur.

## Configuration
Pour activer la vérification web par scan, renseigner l’URL publique du site client dans `admin/js/env.js` (`PUBLIC_SITE_URL`). Sans cette configuration, le PDF reste générable et affiche le code de vérification, mais le QR ne renvoie pas vers une page web.

## Sécurité et données
Aucun script SQL n’a été exécuté ou ajouté pour ce lot. Aucun schéma Supabase, enregistrement, rôle ou permission n’a été modifié. Les données existantes sont lues ; l’archivage PDF utilise le bucket `documents` et les permissions déjà en place.

## Vérifications
- Contrôle syntaxique JavaScript effectué sur les fichiers du projet.
- Archive ZIP contrôlée.
- Tests réels PDF, QR, stockage Supabase et partage Android à effectuer dans l’application connectée.
