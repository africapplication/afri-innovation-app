// Faux Supabase (mémoire) pour tester la page Produits de l'administration dans un vrai navigateur.
const db = { products: [], product_variants: [], stock_movements: [], product_variant_movements: [], categories: [{ id: 'c1', name: 'Textile', kind: 'product', active: true }] };
window.__db = db; window.__uploads = []; window.__rpc = [];
const ok = data => ({ data, error: null });
const builder = table => {
  const st = { op: 'select', filters: [], payload: null, maybe: false, single: false, sel: false };
  const run = () => {
    const rows = db[table] || [];
    const match = r => st.filters.every(([k, v]) => String(r[k]) === String(v));
    if (st.op === 'insert') {
      const made = [].concat(st.payload).map(p => {
        const row = { id: crypto.randomUUID(), stock_qty: 0, product_variants: [], created_at: new Date().toISOString(), active: true, sort_order: 0, ...p };
        (db[table] = db[table] || []).push(row);
        // Comme les déclencheurs SQL : un mouvement de stock met à jour le stock du produit ou de la variante.
        if (table === 'stock_movements') { const pr = db.products.find(x => x.id === p.product_id); if (pr) pr.stock_qty = Number(pr.stock_qty) + Number(p.delta); }
        if (table === 'product_variant_movements') { const v = db.product_variants.find(x => x.id === p.variant_id); if (v) v.stock_qty = Number(v.stock_qty) + Number(p.delta); }
        return row;
      });
      if (!(st.sel || st.single || st.maybe)) return ok(null);
      return ok(st.single || st.maybe ? made[0] : made);
    }
    if (st.op === 'update') { rows.filter(match).forEach(r => Object.assign(r, st.payload)); return ok(null); }
    if (st.op === 'delete') { db[table] = rows.filter(r => !match(r)); return ok(null); }
    const list = rows.filter(match);
    if (table === 'products') list.forEach(r => { r.product_variants = db.product_variants.filter(v => v.product_id === r.id); });
    if (st.maybe || st.single) return ok(list[0] || null);
    return { data: list, error: null, count: list.length };
  };
  const b = new Proxy({}, { get: (_, k) => {
    if (k === 'then') return (res, rej) => Promise.resolve(run()).then(res, rej);
    return (...a) => {
      if (k === 'insert' || k === 'update') { st.op = k; st.payload = a[0]; }
      else if (k === 'delete') st.op = 'delete';
      else if (k === 'select') st.sel = true;
      else if (k === 'eq') st.filters.push([a[0], a[1]]);
      else if (k === 'maybeSingle') st.maybe = true;
      else if (k === 'single') st.single = true;
      return b;
    };
  } });
  return b;
};
const visible = p => p.active && (!p.track_stock || Math.floor(p.stock_qty) >= 1);
const rpc = async (name, args) => {
  window.__rpc.push([name, args]);
  if (name === 'current_user_role') return ok('super_admin');
  if (name === 'my_permissions') return ok({});
  if (name === 'admin_save_product') {
    const p = args.p, id = p.id, ex = db.products.find(x => x.id === id);
    const row = { id, name: p.name, sku: p.sku, description: p.description, category_id: p.category_id, sale_price: p.sale_price, compare_at_price: p.compare_at_price, promo_price: p.promo_price,
      unit: p.unit, track_stock: p.track_stock, low_stock_threshold: p.low_stock_threshold, is_featured: p.is_featured, active: p.active, images: p.images, image_path: p.images[0] || null, product_variants: [] };
    if (ex) { row.stock_qty = Number(ex.stock_qty) + Number(p.stock_delta || 0); Object.assign(ex, row); } else { row.stock_qty = Number(p.initial_stock || 0); row.created_at = new Date().toISOString(); db.products.unshift(row); }
    return ok({ id, created: !ex, active: p.active, visible: visible(db.products.find(x => x.id === id)) });
  }
  if (name === 'admin_set_product_active') { const r = db.products.find(x => x.id === args.p_id); r.active = args.p_active; return ok({ visible: visible(r) }); }
  if (name === 'admin_products_diagnostic') return ok({ is_staff: true, can_write_products: true, can_write_stock: true, bucket_exists: true, bucket_public: true, bucket_limit_bytes: 3145728,
    columns_found: ['images', 'compare_at_price', 'promo_price', 'is_featured', 'published_at', 'category_id'], anon_can_read_products: true, anon_can_read_variants: true,
    products_total: db.products.length, products_active: db.products.filter(p => p.active).length, products_visible: db.products.filter(visible).length });
  return ok(null);
};
export const createClient = () => ({
  auth: { onAuthStateChange() {}, signOut: async () => ({}), getSession: async () => ({ data: { session: { user: { email: 'admin@test.local', id: 'u1' }, access_token: 'tok' } } }) },
  from: builder, rpc, channel: () => { const c = { on: () => c, subscribe: () => c }; return c; }, removeChannel() {},
  storage: { from: () => ({
    upload: async (path, blob, opts) => {
      if (window.__failUpload) return { data: null, error: { message: 'new row violates row-level security policy', statusCode: '403' } };
      window.__uploads.push({ path, type: blob.type, size: blob.size, opts }); return { data: { path }, error: null };
    },
    remove: async () => ({ data: [], error: null }),
    getPublicUrl: p => ({ data: { publicUrl: 'http://127.0.0.1:' + location.port + '/__media/' + p } })
  }) }
});
