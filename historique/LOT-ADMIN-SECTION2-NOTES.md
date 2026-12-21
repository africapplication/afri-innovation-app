AFRIC INNOVATION — ADMIN, SECTION 2 (correctif 21)

- Commandes : bandeau et 4 cartes supprimés ; les compteurs sont dans les pastilles (Toutes / À traiter / En cours / Livrées) ; dates et statut détaillé repliés sous « Plus de filtres » ; 4 requêtes de comptage au lieu de 6.
- Cartes de commande : filet de couleur selon le statut, montant et pastille de statut à droite, client en titre.
- Listes (devis, factures, reçus, paiements, livraisons, achats, dépenses, services, promotions, studio créatif) : montant en gras à droite, statut en pastille colorée, filet de couleur. Champs `st`, `amt`, `label` ajoutés dans js/modules.js.
- Menu du bas : le 3e onglet est Paiements (à défaut Devis, puis Clients selon les droits). Clients passe dans « Plus ». Pastilles du nombre à traiter : commandes à traiter, paiements à vérifier, devis demandés (js/badges.js, rafraîchies toutes les 90 s et à chaque changement de page).
- Tableau de bord : raccourcis Nouvelle commande, Nouveau devis, Nouvelle dépense, Paiements à vérifier, Rapports (selon les droits).
- Cache hors ligne : v6. Nouveaux fichiers : assets/css/v25.css, js/badges.js.
- Aucun fichier SQL modifié.

CORRECTIF 22 (section 3 : fiches et recherche)
- Nouvelles fiches détail (js/fiches.js) ouvertes en touchant une ligne : devis (articles, total, action Chiffrer / Convertir, lien vers la commande), facture (lignes, reste à payer, PDF / Partager), paiement (mode, référence, Valider / Rejeter si en attente, lien vers la commande), client (coordonnées, nombre de commandes, total commandé / encaissé, 10 dernières commandes).
- La recherche globale ouvre directement la fiche (commande, devis, facture, client) au lieu de la liste du module.
- Cache hors ligne : v7. Test : tests/admin-listes.py. Aucun fichier SQL modifié.

CORRECTIF 23 (nettoyage et tests)
- CSS : suppression des styles devenus inutiles du bandeau et des cartes de chiffres de Commandes (admin.css, compact.css).
- Inventaire : 56 classes CSS de l'admin ne sont citées nulle part dans le JS/HTML ; la plupart viennent du client (home-*, store-*, sx-*, timeline…). Non supprimées par prudence : certaines classes sont construites dynamiquement (mg-products, mg-settings…). À traiter avec l'outil de build.
- Tests : `npm run test:admin` lance tests/admin-produits.py et tests/admin-listes.py ; `npm test` lance aussi le test client.

CORRECTIF 24 (client : page Réalisations)
- Suppression de la barre de recherche, du sous-titre, du texte d'introduction, du compteur, du lien « Découvrir la réalisation » et du bouton Partager sur chaque carte (le partage reste dans la fiche).
- Nouvelle disposition : mosaïque de photos 2 colonnes (3 sur grand écran), titre et catégorie sur la photo, réalisation « À la une » en grand en tête, dernière carte pleine largeur si le nombre est impair. Filtres de catégories gardés, masqués s'il n'y a qu'une catégorie.
- app.js et bundle.css reconstruits ; cache client v11.

CORRECTIF 25 (client : Services et Boutique épurés)
- Services : suppression de la recherche, du sous-titre, du texte d'introduction et du compteur ; cartes réduites à photo, nom, prix s'il existe et bouton « Demander un devis » (la description reste dans la fenêtre d'aperçu). Les services sans photo ont un fond bleu nuit avec leur icône.
- Boutique : ligne de compteur « N articles / N offres » retirée. La recherche et le filtre sont conservés.
- app.js et bundle.css reconstruits ; cache client v12.
