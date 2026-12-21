// Modules regroupés par catégories pour la feuille « Plus » : [route, libellé, icône].
export const GROUPS = [
  ['Gestion commerciale', [['dashboard', 'Tableau de bord', 'grid'], ['orders', 'Commandes', 'box'], ['quotes', 'Devis', 'doc'], ['invoices', 'Factures', 'invoice'], ['receipts', 'Reçus', 'receipt'], ['payments', 'Paiements', 'wallet'], ['deliveries', 'Livraisons', 'truck'], ['clients', 'Clients', 'user'], ['promotions', 'Promotions', 'tag'], ['stock', 'Stock', 'layers'], ['suppliers', 'Fournisseurs', 'users'], ['purchases', 'Achats', 'cart'], ['expenses', 'Dépenses', 'coin'], ['reports', 'Rapports et statistiques', 'chart']]],
  ['Contenu', [['products', 'Produits', 'bag'], ['services', 'Services', 'print'], ['achievements', 'Réalisations', 'img'], ['publications', 'Publications', 'doc'], ['media', 'Médiathèque', 'gallery']]],
  ['Communication', [['notifications', 'Notifications', 'bell']]],
  ['Configuration', [['settings', 'Paramètres de l’entreprise', 'settings']]],
  ['Administration', [['users', 'Utilisateurs', 'user'], ['admins', 'Équipe et employés', 'shield']]]
];
export const ALL = GROUPS.flatMap(g => g[1]);
// Indicateurs du tableau de bord : [id, libellé, icône, module ouvert au clic]. Valeurs fournies par Supabase à l’étape 5.
export const KPIS = [
  ['revenue', 'Chiffre d’affaires', 'wallet', 'payments'], ['today', 'Commandes du jour', 'box', 'orders'], ['pending', 'Commandes en attente', 'bell', 'orders'],
  ['done', 'Commandes terminées', 'receipt', 'orders'], ['clients', 'Clients', 'user', 'clients'], ['products', 'Produits disponibles', 'bag', 'products'], ['low', 'Stock faible', 'layers', 'stock']
];
// Menu fixe du bas (les autres modules sont dans la feuille « Plus »).
// Le 3e onglet est Paiements, ou Devis si le rôle n'a pas accès aux paiements, ou Clients à défaut (voir tabsFor). Les autres modules sont dans « Plus ».
export const TABS = [['dashboard', 'Tableau', 'grid'], ['orders', 'Commandes', 'box'], ['payments', 'Paiements', 'wallet'], ['quotes', 'Devis', 'doc'], ['clients', 'Clients', 'user'], ['products', 'Produits', 'bag']];
export const tabsFor = can => { const mid = ['payments', 'quotes', 'clients'].find(r => can(r)); return TABS.filter(t => !['payments', 'quotes', 'clients'].includes(t[0]) || t[0] === mid); };
