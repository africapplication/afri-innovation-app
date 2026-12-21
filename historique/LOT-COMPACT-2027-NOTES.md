# LOT COMPACT 2027 — client + administration

## Corrigé
- **Barres de recherche** : un seul composant `.sbar` (loupe + champ + bouton ×) dans les deux applications.
  Cause du double cadre : des règles globales `#view input{border,min-height…}` s'appliquaient aussi au champ placé dans la barre.
  Client : services, réalisations, boutique, commandes, devis. Admin : commandes, publications, modules, médias, menu « Plus ».
- **Tailles de texte** : nouvelle feuille finale `compact.css` (client et admin) — titres, cartes, listes, boutons réduits.
- **Services** : cartes compactes, prix « Sur devis / Tarif personnalisé » mis en colonne, pastilles de filtre et pastille de catégorie stylées.
- **Devis (client)** : liste refondue — recherche, filtres (Tous / En attente / Validés / Commandés), statut coloré, « À chiffrer » au lieu de « 0 FCFA », lien « Voir la commande » pour un devis transformé.
- **Suivi de commande (anomalies)** :
  1. une étape sautée par l'équipe (ex. En attente → Prête) restait « À venir » alors que les suivantes étaient faites → elle est maintenant « Terminée » ;
  2. la dernière étape « Livrée » affichait « 4 » au lieu d'une coche ;
  3. libellé « Prête pour le retrait » quand la commande est en retrait boutique ;
  4. doublon du titre « Mes commandes » supprimé.
- Listes admin plus denses (cartes, badges, boutons).

## À faire après installation
`npm install && npm run build` (régénère client/assets/app.js et bundle.css), puis republier. Les caches hors-ligne sont versionnés (client `afric-v3-compact-2027`, admin `afric-admin-v3.4-compact`).

## Complément — en-têtes de page compacts
Commandes, Boutique, Services, Réalisations et Notifications : sous-titres, surtitres et bandeaux d'introduction réduits ou masqués ; statistiques des commandes sur une seule ligne ; bandeau promo de la boutique en une ligne. Le contenu (listes, produits) remonte en haut de l'écran.

## Complément — boutique
Panier en double retiré de l'en-tête (il reste dans la barre du haut avec son compteur) ; catégories et bouton filtre sur une seule ligne ; panneau de filtres pleine largeur sous la barre (prix min/max, tri, réinitialiser).
