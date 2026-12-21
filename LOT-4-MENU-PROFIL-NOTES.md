# LOT 4 — Menu latéral (style ChatGPT) + Profil (application client)

## Menu latéral
- Structure : marque + fermer, recherche, action principale « Demander un devis », sections repliables, compte en bas.
- Ordre : Explorer (Accueil, Boutique, Services, Réalisations) · Mes achats (Suivi, Panier, Notifications, Mes adresses) · Entreprise (Contact, Partenaires, À propos, WhatsApp).
- Sections repliables ; l'état est retenu (localStorage « dr-closed »). « Entreprise » est repliée à la première visite.
- Page active marquée ; pastilles : articles du panier, notifications non lues.
- Recherche dans le menu (Entrée = premier résultat ; sans résultat : « Chercher dans la boutique »).
- Pied de menu : avatar + nom + e-mail ; un appui ouvre un petit menu (Profil, Paramètres, Préférences de notifications, Mode nuit/clair, Aide WhatsApp, Se déconnecter avec confirmation). Visiteur : Se connecter / Créer un compte / thème.
- Balayage vers la gauche pour fermer ; clair/sombre automatiques ; animations réduites respectées.

## Profil
- Ordre : identité (avatar + anneau de complétion) → activité (commandes, non lues, panier) → informations → raccourcis → sécurité → aide → déconnexion.
- « Enregistrer » actif seulement si une valeur change ; le nom se met à jour dans le menu.
- Mot de passe : afficher/masquer, indicateur de force. Visiteur : écran d'accueil avec avantages.

## Fichiers
- Nouveau : client/assets/css/lot4-menu-profil.css
- Modifiés : client/js/components/drawer.js, client/js/pages/profile.js, client/js/ui.js (icônes + initiales), client/js/pages/shop.js (recherche venue du menu), client/index.html, client/sw.js (cache afric-v35)
- Aucune modification de la base de données. L'administration n'est pas touchée.

## Lot 4B — menu simplifié
- Sections « Explorer » et « Mes achats » retirées (la barre d'onglets du bas les couvre déjà) ; il reste : Demander un devis, Entreprise, compte.
- Menu plus étroit (270 px max), fond flou, seules les écritures sont lisibles ; toucher une zone vide (menu ou fond flou) ferme le menu.
