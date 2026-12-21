# LOT 5B — Menu administration : fond flou + icônes artistiques

## Cause du problème
admin/index.html ne chargeait pas admin/assets/css/lot5-menu.css : le menu admin n'avait donc ni le fond flou ni les icônes « duo » du client (et le service worker ne les mettait pas en cache).

## Corrections (administration uniquement, client inchangé)
- admin/index.html : ajout de <link ... lot5-menu.css>.
- admin/sw.js : version afric-admin-v29 ; ajout de lot5-menu.css, menu-icons.js, components/drawer.js au cache.
- admin/assets/css/lot5-menu.css (bloc « V2 » en fin de fichier) :
  - fond : flou 18 px + saturation, léger voile doré en haut à gauche ;
  - icônes : pastilles en verre teinté (reflet, lueur, ombre interne), une teinte par catégorie, trait blanc, touche lumineuse avec halo ;
  - page active : pastille dorée pleine, trait bleu nuit, halo ;
  - survol/appui : la pastille se soulève et s'incline ;
  - ouverture du menu : apparition des lignes en cascade (désactivée si « réduire les animations ») ;
  - filet doré sous les titres de section.
- Couleurs de la marque conservées (ivoire, bleu nuit, or champagne). Aucune modification de la base de données.

## À savoir
- Vider le cache / réinstaller la PWA admin pour voir le changement (le service worker passe en v29).
- Pour le build Android : relancer `npm run build:apps` (les bundles app.js ne sont pas régénérés ici).

## V3 — Feuille « Plus » (barre du bas)
- Constat : dans cette archive, admin/js/components/drawer.js n'est branché nulle part (aucun appel à initDrawer) : le menu qui s'ouvre réellement est la feuille « Plus ». C'est elle qui est refaite.
- admin/js/components/shell.js : feuille « Plus » reconstruite — 19 modules classés par catégorie (Gestion commerciale, Contenu, puis Communication / Configuration / Administration sur une même ligne), grille de 4 colonnes alignée, icônes artistiques (menu-icons.js), pied à une ligne (Guide, Nuit/Clair, Quitter en deux appuis). La recherche de la feuille est retirée (la loupe du haut la remplace).
- Fond flou (scrim) ; un appui dans le vide (fond, ou espace libre de la feuille), Échap ou un balayage vers le bas referment.
- admin/js/back.js : cible le nouveau bouton de fermeture (.pl-x).
- admin/assets/css/lot5-menu.css : bloc V3. admin/sw.js : afric-admin-v30.
- Testé (Chromium, Supabase simulé) : aucun défilement à 390×844 et 360×640, fond flou actif, fermeture dans le vide, navigation depuis une tuile.
- V4 : feuille « Plus » sans cadre ni fond propre, fond flou identique au menu latéral du client (blur 16 px) ; sw afric-admin-v31.
- V5 : ombres/halos colorés retirés autour des icônes ; sw afric-admin-v32.

## V6 — Notifications compactes (client + administration)
- Nouveau fichier identique dans admin/assets/css/notif-v2.css et client/assets/css/notif-v2.css, chargé en dernier (index.html + service workers : admin v33, client afric-v37).
- Liste : en-tête réduit, filtres sur une seule ligne défilante (compteur dans la pastille), jours en simple intertitre, cartes plus basses (icône 40 px, titre 13,5 px, texte limité à 2 lignes, étiquette « Nouveau » remplacée par le point doré).
- Détail, réglages, message d'arrivée (toast) et pastille de la cloche : icônes et textes réduits.
- Aucune modification de la base ni du code JavaScript des notifications.
