# Base de données AFRIC INNOVATION

Scripts : `database/schema.sql` → `policies.sql` → `seed.sql` (+ `verify.sql`). Montants en **FCFA entiers**, fuseau des dates métier : `Africa/Niamey`.

## Principes de sécurité
- **RLS activée sur toutes les tables** ; sans politique, l'accès est refusé.
- **Un client ne lit que ses lignes** (`client_id = auth.uid()`). Il n'écrit directement que son profil, ses adresses, ses projets du Studio (brouillons) et le statut « lu » de ses notifications.
- **Tout le reste passe par des fonctions serveur** (`rpc`), qui lisent les prix en base : le client n'envoie jamais un prix, un total ou un statut.
- **Le rôle ne vient jamais des métadonnées de l'utilisateur** : il vient de la table `admins`, que seul le super administrateur modifie.
- **Prix d'achat séparés** (`product_costs`, module `costs`) : invisibles pour les clients et les employés.
- Journaux immuables : `stock_movements`, `activity_logs`, `order_status_history`. Les paiements ne se suppriment pas, ils se *rejettent*.
- Aucune donnée n'est inventée : produits, prix, clients, partenaires = vides ; services = liste officielle **sans prix (sur devis)**.

## Rôles et permissions
Table `role_permissions` (modifiable par le super administrateur). Valeurs de départ :

| Module | Super admin | Admin | Employé |
|---|---|---|---|
| Tout le catalogue, commandes, devis, factures, paiements, achats, dépenses, rapports, paramètres | ✔ lecture/écriture/suppression | ✔ idem | — voir ci-dessous |
| Administrateurs | ✔ | lecture seule | — |
| Utilisateurs | ✔ | lecture/écriture (pas de suppression) | — |
| Prix d'achat (`costs`) | ✔ | ✔ | ✘ |
| Employé : commandes, devis, stock, livraisons, paiements, projets Studio | | | lecture + écriture |
| Employé : tableau de bord, clients, services, produits, réalisations, reçus, factures, notifications | | | lecture seule |

Un membre du personnel est aussi un compte Auth ; un **client** est un compte sans ligne dans `admins`.

## Tables (22 + 8 techniques)
`profiles`, `addresses`, `admins`, `role_permissions` · `categories`, `services`, `products`, `product_costs`, `promotions`, `achievements`, `partners` · `quotes`, `quote_items`, `orders`, `order_items`, `order_status_history` · `invoices`, `payments`, `receipts` · `stock_movements`, `suppliers`, `purchases`, `purchase_items`, `expenses`, `deliveries` · `creative_projects`, `notifications`, `settings`, `activity_logs`, `document_counters`.

## Règles métier appliquées par la base
- **Numérotation** automatique par année : `CMD-2026-0001`, `DEV-…`, `FAC-…`, `REC-…`, `ACH-…`. Non modifiable.
- **Statuts de commande** : `pending → confirmed → in_production → ready → delivered`, `cancelled` possible avant livraison. Aucun retour en arrière ; une commande livrée/annulée est figée. Chaque changement est historisé et notifie le client.
- **Stock** : `products.stock_qty` n'est modifiable que par des mouvements (`stock_movements`). La **confirmation** d'une commande sort le stock (une fois) ; l'**annulation** le restitue ; un stock négatif est refusé avec un message clair. Stock initial = un mouvement de raison `initial`.
- **Totaux** : `total = sous-total − remise + frais de livraison`, recalculés par la base. `balance_due` et `payment_status` (`unpaid/partial/paid`) sont calculés.
- **Paiements** : le montant validé ne peut pas dépasser le reste à payer ; un reçu est créé à la validation ; un paiement validé est immuable (seul un administrateur peut l'annuler → le reçu devient `void`).
- **Factures** : lignes figées à l'émission ; une seule facture active par commande ; statut `paid` mis à jour automatiquement.
- **Doubles commandes** : clé d'idempotence `idempotency_key` (unique par client).
- **Ventes au comptoir** : `client_id` peut être vide si `customer_name` est renseigné (réservé au personnel).
- **Studio** : un projet envoyé (`submitted`) n'est plus modifiable par le client.

## Fonctions appelables (`supabase.rpc('nom', {…})`)
| Fonction | Qui | Rôle |
|---|---|---|
| `create_order(p_items, p_delivery_mode, p_address_id, p_notes, p_promo_code, p_idempotency_key)` | client | Crée la commande ; items = `[{type:'product'\|'service', id, quantity, note?, creative_project_id?}]` |
| `request_quote(p_description, p_items, p_idempotency_key)` | client | Demande de devis (`[{label, quantity, description?, service_id?}]`) |
| `convert_quote_to_order(p_quote_id)` | client propriétaire / personnel | Devis **validé** → commande |
| `cancel_my_order(p_order_id)` | client | Annule une commande « en attente » non payée |
| `create_invoice_from_order(p_order_id)` | personnel | Émet la facture |
| `receive_purchase(p_purchase_id)` | personnel | Réception d'achat : entrées de stock + prix d'achat |
| `admin_dashboard()` | personnel | Indicateurs (null si droit absent) |
| `admin_search(p_q)` | personnel | Recherche globale (clients, commandes, devis, factures, produits, services) |
| `my_permissions()` / `current_user_role()` | connecté | Construire le menu / rediriger selon le rôle |
| `promote_to_staff(p_email, p_role)` | super admin | Donne un rôle à un compte existant |

Validation d'un devis par l'administration : `update quotes set status = 'validated'` (après saisie des prix dans `quote_items`).

## Notifications automatiques (table `notifications`, Realtime)
Nouvelle commande / demande de devis / projet Studio → personnel (`audience='staff'`). Changement de statut, devis validé ou refusé, paiement reçu, projet examiné → client.

## Limites connues (à connaître avant l'étape 5)
- **Scripts relus mais non exécutés** sur un vrai PostgreSQL dans cet environnement : lancez `verify.sql` et faites un premier essai (compte client + commande) avant d'aller plus loin. Toute erreur affichée par le SQL Editor doit m'être renvoyée telle quelle.
- La marge par vente utilise le prix d'achat **actuel** (pas de coût figé par ligne de commande).
- Les notifications « personnel » sont partagées (un seul état « lu » pour toute l'équipe).
- Suppression d'un compte client qui a des commandes : refusée (intégrité comptable) ; désactivez-le plutôt.
- Les PDF (factures, reçus) sont générés côté application à l'étape 6, puis déposés dans le bucket `documents`.
