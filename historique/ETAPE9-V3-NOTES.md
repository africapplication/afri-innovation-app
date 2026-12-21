# Étape 9 V3 — améliorations client

Cette livraison ajoute un panier client persistant sur l'appareil et le parcours de confirmation de commande via la fonction Supabase `create_order` déjà documentée dans `documentation/DATABASE.md`.

- Ajout/retrait et modification des quantités dans le panier.
- Envoi des articles par identifiants (aucun prix ni total fourni au serveur).
- Choix retrait sur place / livraison et notes de commande.
- Le serveur reste responsable du calcul des prix, des stocks et des totaux.
- La boutique n'affiche que les produits actifs.
- Aucun script SQL n'a été ajouté, modifié ou exécuté.
- Les données existantes et la configuration Supabase sont conservées.

Limites restantes : les modules d'administration marqués « Bientôt disponible », le suivi détaillé, les fonctions de catalogue CRUD et l'export PDF doivent encore être complétés et testés sur le vrai projet Supabase. Le parcours de commande doit être validé avec un compte client de test avant publication.
