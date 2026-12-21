import { sb } from './supabase.js';
import { COMPANY, HERO_PHOTOS, TILE_IMAGES } from './config.js';
import { mediaUrl } from './data.js';
// Remplace les valeurs de config.js par celles de la table « settings » (publiques). Hors ligne : on garde config.js.
export async function loadPublicSettings() {
  try {
    const { data, error } = await Promise.race([sb.from('settings').select('key,value'), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2000))]);
    if (error || !data) return;
    const s = Object.fromEntries(data.map(r => [r.key, r.value]));
    if (s.company) for (const k of ['slogan', 'phones', 'whatsapp', 'email', 'address']) if (s.company[k]) COMPANY[k] = s.company[k];
    if (Array.isArray(s.hero_photos)) HERO_PHOTOS.splice(0, HERO_PHOTOS.length, ...s.hero_photos.map(mediaUrl).filter(Boolean));
    if (s.tile_images && typeof s.tile_images === 'object') for (const [k, v] of Object.entries(s.tile_images)) TILE_IMAGES[k] = mediaUrl(v);
  } catch (e) { /* hors ligne : valeurs de config.js */ }
}
