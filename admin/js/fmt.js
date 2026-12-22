export const fcfa = n => n == null ? '—' : new Intl.NumberFormat('fr-FR').format(n) + ' FCFA';
export const num = n => n == null ? '—' : new Intl.NumberFormat('fr-FR').format(n);
export const when = d => d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Niamey' }) : '—';
export const ST = { pending: 'En attente', confirmed: 'Confirmée', in_production: 'En production', ready: 'Prête', shipping: 'En cours de livraison', delivered: 'Livrée', cancelled: 'Annulée',
  requested: 'Demandé', validated: 'Validé', rejected: 'Refusé', converted: 'Converti', expired: 'Expiré', issued: 'Émise', paid: 'Payée', void: 'Annulé',
  to_prepare: 'À préparer', in_transit: 'En route', failed: 'Échec', ordered: 'Commandé', received: 'Reçu', draft: 'Brouillon', submitted: 'Envoyé', in_review: 'En examen', accepted: 'Accepté' };
export const ROLE = { super_admin: 'Super administrateur', admin: 'Administrateur', employee: 'Employé' };
