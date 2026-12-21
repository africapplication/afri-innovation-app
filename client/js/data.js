import { sb } from './supabase.js';
export const fcfa = n => new Intl.NumberFormat('fr-FR').format(n) + ' FCFA';
export const when = d => new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Niamey' });
// Chemin du bucket public « public-media » → adresse complète (une URL https complète est gardée telle quelle).
export const mediaUrl = p => !p ? '' : /^https?:\/\//.test(p) ? p : sb.storage.from('public-media').getPublicUrl(p).data.publicUrl;
export async function q(req) { const { data, error } = await req; if (error) throw error; return data; }
