# V10 — Documents Premium

## Améliorations
- Aperçu PDF intégré dans une fenêtre de l'administration pour les devis, factures et reçus.
- Choix du format A4, ticket 80 mm ou ticket 58 mm.
- Téléchargement, impression depuis l'aperçu et partage natif Android lorsque disponible.
- Accès WhatsApp avec message prérempli et informations de vérification.
- Présentation PDF harmonisée avec bordeaux et accents or, logo et coordonnées de l'entreprise.
- Les factures et reçus A4 conservent leur archivage cloud existant. Les devis sont générés à la demande sans supposer l'existence d'une colonne d'archivage supplémentaire.

## Compatibilité et limites
- Les données restent lues depuis les tables existantes `quotes`, `quote_items`, `invoices`, `receipts`, `payments`, `orders`, `profiles` et `settings`.
- Aucune migration SQL n'est requise par cette évolution.
- Le partage de fichiers dépend du support du navigateur/Android. En l'absence de partage natif, le téléchargement est proposé.
- Tester sur Android connecté à Supabase avant déploiement public.
