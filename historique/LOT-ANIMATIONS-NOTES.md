# LOT ANIMATIONS (client + admin)
Fichiers : assets/css/anim-pro.css, js/anim-pro.js (importé par main.js, inclus dans app.js). sw : afric-v25 / afric-admin-v19.
Contenu : skeleton + fondu des images, vol vers le panier + rebond du badge, transitions de pages, coche + confettis (window.africFx.celebrate()), secousse d'erreur, coche sur bouton réussi, compteurs, tirer-pour-actualiser, carrousel auto, suivi de commande animé, splash doré, nouvelle ligne en surbrillance (admin), window.africFx.collapse(el) pour replier une ligne supprimée.

## LOT 2 UI (démarrage, guide, voile verre, barre, icônes)
assets/css/lot2-ui.css (client + admin) : fondu de la barre réduit (~12 px), splash animé (halo, anneau, balayage doré), guide sombre avec halos / puces flottantes / apparitions, voile flou « verre » (ux.js : Enregistrement… → coche « Terminé »), flou des fenêtres.
Icônes : ui.js (accueil, boutique, réalisations, suivi, cloche, panier, profil, recherche, discussion). sw : afric-v26 / afric-admin-v20.

## LOT 3 UI
En-tête client abaissé (variable --top-gap, min. 18 px sous la barre d'état), menu carré doré + capsule panier/notifications, pastille de notifications non coupée.
Nouvelle barre du bas « bulle » (client + admin) et nouvelle famille d'icônes (accueil, boutique, services, réalisations, suivi).
Logo de démarrage arrondi (admin), démarrage plus long : 2,8 s à la première ouverture de la session, 1,4 s ensuite. sw : afric-v27 / afric-admin-v21.

## Correctif en-tête
En-tête client aligné sur l admin (safe-area + 10 px, contenu à safe-area + 74 px), boutons menu / panier / notifications ronds et séparés. sw : afric-v28 / afric-admin-v22.
