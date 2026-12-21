import { offlineFetch, storage, initOffline } from './offline.js';
import { track } from './ux.js';
import { createClient } from '../assets/vendor/supabase.js';
import { SUPABASE_URL, SUPABASE_KEY } from './env.js';
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage }, global: { fetch: track(offlineFetch) } });
initOffline(sb);
