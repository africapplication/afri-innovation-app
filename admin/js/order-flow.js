// Circuit de suivi des commandes (LOT 1). La boutique (orders.circuit = 'shop') a son propre parcours,
// adapté au mode de réception. Les services gardent leur parcours habituel.
// Copie identique dans admin/js/order-flow.js (les deux applications sont empaquetées séparément).
export const isShop = o => o?.circuit === 'shop';
export const isDelivery = o => o?.delivery_mode === 'delivery';

const SHOP_PICKUP = ['pending', 'confirmed', 'in_production', 'ready', 'delivered'];
const SHOP_DELIVERY = ['pending', 'confirmed', 'in_production', 'shipping', 'delivered'];
export const shopSteps = o => isDelivery(o) ? SHOP_DELIVERY : SHOP_PICKUP;

// Position dans le parcours boutique. Une commande à livrer restée « prête » compte comme « en préparation ».
export const shopIndex = (o, status = o.status) => shopSteps(o).indexOf(isDelivery(o) && status === 'ready' ? 'in_production' : status);

// Libellés courts sous les barres de progression.
const SHORT = { pending: 'Reçue', confirmed: 'Confirmée', in_production: 'Préparation', ready: 'Prête', shipping: 'En livraison' };
export const shortLabel = (o, status) => status === 'delivered' ? (isDelivery(o) ? 'Livrée' : 'Récupérée') : SHORT[status] || status;

// Libellé complet d'un statut ; « fallback » (libellés existants) sert aux commandes de services.
export function statusLabel(o, status, fallback) {
  if (!isShop(o)) return fallback?.[status] || status;
  if (status === 'pending') return 'Commande reçue';
  if (status === 'confirmed') return 'Commande confirmée';
  if (status === 'in_production') return 'En préparation';
  if (status === 'ready') return isDelivery(o) ? 'Prête à être expédiée' : 'Prête à être récupérée';
  if (status === 'shipping') return 'En cours de livraison';
  if (status === 'delivered') return isDelivery(o) ? 'Livrée' : 'Récupérée à la boutique';
  if (status === 'cancelled') return 'Annulée';
  return fallback?.[status] || status;
}

// Actions possibles pour l'administration sur une commande boutique (jamais de retour en arrière).
const ACTION = { confirmed: 'Confirmer la commande', in_production: 'Mettre en préparation', ready: 'Prête à être récupérée', shipping: 'Expédier (en cours de livraison)' };
export function shopActions(o) {
  if (o.status === 'delivered' || o.status === 'cancelled') return [];
  const next = shopSteps(o).slice(shopIndex(o) + 1)
    .map(s => [s, s === 'delivered' ? (isDelivery(o) ? 'Clôturer : livrée' : 'Clôturer : récupérée à la boutique') : ACTION[s]]);
  return [...next, ['cancelled', 'Annuler la commande']];
}
