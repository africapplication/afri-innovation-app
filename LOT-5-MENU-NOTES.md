# LOT 5 — Menu latéral client rangé + menu administration au même modèle + icônes « duo »

## Application client
- Le petit menu du compte (profil, paramètres, préférences de notifications, mode nuit, aide WhatsApp) est **supprimé**.
- Dans le menu latéral : section « Mon espace » (Mon profil, Paramètres, Préférences de notifications), section « Entreprise » (Contact, Partenaires, À propos, Aide sur WhatsApp — le doublon « Écrire sur WhatsApp » est retiré), puis « Mode nuit / Mode clair » avec un interrupteur.
- Pied du menu : un appui sur le compte ouvre le profil ; bouton de déconnexion à côté (1er appui = « Confirmer », 2e appui = déconnexion ; reprend l'état normal après 4 s). Visiteur : Se connecter / Créer un compte.
- « Préférences de notifications » passe sur deux lignes au lieu d'être coupé.

## Application administration
- Nouveau menu latéral identique à celui du client (marque, recherche, sections repliables, fond flou, balayage pour fermer, Échap) : admin/js/components/drawer.js.
- S'ouvre avec le nouveau bouton en haut à gauche **et** avec « Plus » (la feuille du bas est remplacée).
- « Tableau de bord » en accès rapide (bouton doré), une section repliable par catégorie, pastilles « à traiter » recopiées de la barre du bas, mode nuit (interrupteur), « Revoir le guide », compte (e-mail + rôle) et déconnexion en deux appuis.
- Recherche : filtre les modules ; sans résultat, bouton « Chercher dans les données » (ouvre la recherche globale).
- Sur petit écran, la vignette du logo de l'en-tête est masquée pour laisser la place au bouton menu.

## Icônes « duo »
- Fichier commun client/js/menu-icons.js = admin/js/menu-icons.js (à garder identiques) : 40 icônes dessinées à la main, trait fin + touche dorée translucide, dans une pastille de verre ; la page active passe en doré.

## Fichiers
- Nouveaux : client/js/menu-icons.js, client/assets/css/lot5-menu.css, admin/js/menu-icons.js, admin/js/components/drawer.js, admin/assets/css/lot5-menu.css
- Modifiés : client/js/components/drawer.js, client/index.html, client/sw.js (afric-v36), admin/js/components/shell.js, admin/js/ui.js (icône « chevd »), admin/index.html, admin/sw.js (afric-admin-v28), tests/admin-listes.py
- Aucune modification de la base de données.

## À savoir
- index.html charge les modules sources (js/main.js) : rien à compiler pour voir ces changements. Les fichiers client/assets/app.js et admin/assets/app.js (bundles) ne sont pas régénérés ici : relancer `npm run build:apps` avant tout usage du bundle ou du build Android.
- tests/admin-produits.py échoue déjà sur l'archive d'origine (attend #pe-form) : sans rapport avec ce lot.
