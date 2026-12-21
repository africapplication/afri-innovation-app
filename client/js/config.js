// Informations officielles AFRIC INNOVATION. Aucune autre donnée administrative ne doit être ajoutée ici.
export const COMPANY = {
  name: 'AFRIC INNOVATION',
  slogan: 'Votre partenaire pour tous vos besoins informatiques et de communication !',
  phones: ['90 74 51 58', '88 80 00 05', '89 38 66 01'],
  whatsapp: 'https://wa.me/22790745158',
  email: 'africinnovation@yahoo.com',
  address: 'Quartier Dar Es Salam, Ancien Pavé, Niamey, Niger',
  rccm: 'NE-NIM-01-2023-A10-03889',
  nif: '70869/P',
  currency: 'FCFA',
  activities: ['Infographie', 'Impression', 'Gadgets publicitaires', 'Commerce général']
};
// Liste officielle des services (sera remplacée par la table Supabase « services » à l’étape 5).
export const SERVICES = ['Création graphique et infographie', 'Impression de documents', 'Photocopie', 'Saisie de documents', 'Scannage', 'Reproduction', 'Sérigraphie', 'Impression sur T-shirts', 'Personnalisation de mugs, bols et porte-clés', 'Cartes de visite', 'Affiches publicitaires', 'Bâches et vinyles', 'Fournitures scolaires', 'Gadgets publicitaires', 'Autres prestations personnalisées'];
// Images des boutons de l’accueil. Laisser '' pour afficher l’icône. Exemple : 'assets/img/tiles/services.jpg' (ou une URL https).
// À l’étape 5, ces valeurs viendront de la table « settings » et se changeront depuis l’administration.
export const TILE_IMAGES = { services: '', gallery: '', cart: '' };
// Album photo de la grande carte de l’accueil (défilement automatique, points cliquables, balayage tactile).
// Laisser [] pour garder la carte bleu nuit. Exemple : ['assets/img/album/photo1.jpg', 'assets/img/album/photo2.jpg'].
// À l’étape 5, les photos viendront de Supabase Storage et se géreront depuis l’administration.
export const HERO_PHOTOS = [];
// Partenaires (nom, logo et lien facultatifs). Vide tant qu’aucun partenaire n’est officiellement confirmé ; géré depuis l’administration à l’étape 5.
export const PARTNERS = []; // ex. { name: 'Nom', logo: 'assets/img/partners/nom.png', url: 'https://…' }

HERO_PHOTOS.push(...['objets', 'studio', 'impression'].map(n => `assets/img/album/${n}.webp`));
Object.assign(TILE_IMAGES, { services: 'assets/img/album/impression.webp', gallery: 'assets/img/album/maillot-niger.webp' });
// Travaux affichés dans « Réalisations », en plus de ceux ajoutés depuis l’administration.
export const WORKS = [['maillot-niger', 'Maillot personnalisé', 'Nom et numéro'], ['maillot-rouge', 'Flocage de maillot', 'Nom, numéro et logo'], ['banniere', 'Bannière publicitaire', 'Conception pour Bindji Fashion']];

// Une photo différente par service. Le premier motif qui correspond au nom (sans accents ni majuscules) l'emporte.
// '' = pas encore de photo : la carte affiche une vignette aux couleurs de la marque. Pour ajouter une photo : la déposer dans
// assets/img/services/ (format WebP, 800 px de large) et écrire son chemin ci-dessous, ou la téléverser depuis l'administration (Médiathèque > Services).
export const SERVICE_PHOTOS = [
  [/t-?shirt|textile|maillot|vetement/, 'assets/img/home/textile.webp'],
  [/serigraph|flocage/, 'assets/img/album/maillot-rouge.webp'],
  [/mug|bol|porte-?cle|objet/, 'assets/img/home/objets-personnalises.webp'],
  [/gadget/, 'assets/img/home/gadgets-publicitaires.webp'],
  [/bache|vinyle|banniere/, 'assets/img/album/banniere.webp'],
  [/affiche/, 'assets/img/album/studio.webp'],
  [/carte.*visite/, ''],
  [/scann?age|scan/, ''],
  [/reproduction/, ''],
  [/fourniture|scolaire/, ''],
  [/photocop/, 'assets/img/album/impression.webp'],
  [/saisie/, 'assets/img/home/saisie-documents.webp'],
  [/graphi|infograph|design|logo/, 'assets/img/home/infographie.webp'],
  [/impression/, 'assets/img/home/impression.webp'],
  [/autre/, 'assets/img/album/objets.webp']
];
export const servicePhoto = name => {
  const n = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return (SERVICE_PHOTOS.find(([re]) => re.test(n)) || [0, ''])[1];
};
