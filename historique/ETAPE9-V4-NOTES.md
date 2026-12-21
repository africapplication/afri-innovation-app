# Étape 9 V4 — suivi des commandes et livraison

## Ajouts
- Le client peut consulter ses commandes, leur progression, les montants payés et le solde restant.
- Détail dépliable : lignes commandées, notes et historique des changements de statut.
- Le suivi utilise `order_status_history` et les politiques RLS existantes pour limiter les données aux commandes du client connecté.
- Le choix « livraison » charge les adresses déjà enregistrées ; une adresse est requise avant l'appel à `create_order`.
- L'adresse par défaut est présélectionnée lorsqu'elle existe.

## Sécurité et base de données
- Aucun script SQL ajouté, modifié ou exécuté.
- Aucun prix ni statut n'est modifié depuis le client.
- Aucun accès cross-client : les requêtes sont filtrées par le client connecté et restent soumises à RLS.
- Les adresses doivent être créées dans le profil avant une commande en livraison.

## Tests requis
1. Client sans adresse : livraison doit être bloquée avec un message explicite.
2. Client avec une adresse par défaut : elle doit être présélectionnée.
3. Commande retrait : l'envoi doit continuer sans adresse.
4. Commande client A : les détails ne doivent jamais être visibles au client B.
5. Changement de statut depuis l'administration : l'historique doit afficher la nouvelle étape.
