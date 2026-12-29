// Envoie une notification push (Firebase Cloud Messaging) à chaque nouvelle ligne de la table `notifications`.
// Appelée par un Database Webhook (INSERT sur public.notifications). Secrets à définir : voir documentation/PUSH-FIREBASE-2027.md
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SA = JSON.parse(Deno.env.get('FIREBASE_SERVICE_ACCOUNT') || '{}');
const SECRET = Deno.env.get('PUSH_WEBHOOK_SECRET') || '';
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const b64u = (s: string) => btoa(s).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
let cached = { token: '', exp: 0 };
async function accessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached.token && cached.exp - 60 > now) return cached.token;
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: SA.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = String(SA.private_key || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claim}`)));
  const jwt = `${head}.${claim}.${b64u(String.fromCharCode(...sig))}`;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }) });
  const j = await r.json();
  if (!j.access_token) throw new Error('Jeton Google refusé : ' + JSON.stringify(j));
  cached = { token: j.access_token, exp: now + Number(j.expires_in || 3600) };
  return cached.token;
}

// Même règle de catégorie que l'application (notif-kit.js).
const KINDS = ['order', 'payment', 'message', 'promo', 'system', 'stock', 'quote'];
function catOf(n: { kind?: string; title?: string; link?: string }): string {
  const k = String(n.kind || '').toLowerCase(), t = `${n.title || ''} ${n.link || ''}`;
  if (KINDS.includes(k)) return k;
  if (k === 'creative') return 'quote';
  if (/paiement|payment|rembours/i.test(t)) return 'payment';
  if (/devis|quote/i.test(t)) return 'quote';
  if (/commande|order|livr/i.test(t)) return 'order';
  if (/message|r[ée]ponse/i.test(t)) return 'message';
  if (/offre|promo|r[ée]duction/i.test(t)) return 'promo';
  if (/stock/i.test(t)) return 'stock';
  return 'system';
}

Deno.serve(async (req) => {
  if (!SECRET || req.headers.get('x-webhook-secret') !== SECRET) return new Response('forbidden', { status: 403 });
  const body = await req.json().catch(() => null);
  const n = body?.record;
  if (body?.type !== 'INSERT' || !n?.title) return new Response('ignored');
  try {
    let q = sb.from('device_tokens').select('token,off_cats');
    q = n.audience === 'staff' ? q.eq('app', 'admin') : q.eq('user_id', n.user_id).eq('app', 'client');
    const { data: rows, error } = await q;
    if (error) throw error;
    const cat = catOf(n);
    const targets = (rows || []).filter((r) => !(r.off_cats || []).includes(cat));
    if (!targets.length) return new Response('no device');
    const at = await accessToken();
    let sent = 0;
    for (const t of targets) {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${SA.project_id}/messages:send`, {
        method: 'POST', headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { token: t.token, notification: { title: String(n.title).slice(0, 160), body: String(n.body || '').slice(0, 300) }, data: { link: String(n.link || ''), kind: String(n.kind || '') }, android: { priority: 'HIGH' }, apns: { headers: { 'apns-priority': '10' }, payload: { aps: { sound: 'default' } } } } }),
      });
      if (r.ok) { sent++; continue; }
      const txt = await r.text();
      if (r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(txt)) await sb.from('device_tokens').delete().eq('token', t.token);
      else console.error('FCM', r.status, txt);
    }
    return new Response(`sent ${sent}/${targets.length}`);
  } catch (e) {
    console.error(e);
    return new Response('error', { status: 500 });
  }
});
