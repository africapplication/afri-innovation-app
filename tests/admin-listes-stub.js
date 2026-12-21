const now = new Date().toISOString();
const D = {
  orders: [
    { id: 'o1', client_id: 'c1', number: 'CMD-001', status: 'pending', total: 150000, amount_paid: 50000, customer_name: 'Awa Moussa', created_at: now, profiles: null },
    { id: 'o2', number: 'CMD-002', status: 'delivered', total: 20000, amount_paid: 20000, customer_name: 'Ali', created_at: now, profiles: null },
    { id: 'o3', number: 'CMD-003', status: 'ready', total: 9000, amount_paid: 0, customer_name: 'Zara', created_at: now, profiles: null }],
  payments: [{ id: 'p1', order_id: 'o1', amount: 50000, method: 'airtel_money', status: 'pending', reference: 'AB12', paid_at: now, orders: { number: 'CMD-001' } }],
  quotes: [{ id: 'q1', number: 'DEV-001', status: 'requested', total: 0, customer_name: 'Bob', created_at: now, profiles: null }],
  profiles: [{ id: 'c1', full_name: 'Awa Moussa', phone: '90123456', email: 'awa@x.ne', created_at: now }],
  quote_items: [{ quote_id: 'q1', label: 'Affiche', quantity: 2, unit_price: 5000, line_total: 10000, created_at: now }],
  expenses: [{ id: 'e1', label: 'Encre', category: 'Matériel', amount: 12000, expense_date: now }],
  notifications: [{ id: 'n1', audience: 'staff', title: 'Nouvelle commande CMD-001', body: 'Awa Moussa a passé commande.', kind: 'order', link: null, read_at: null, created_at: now }]
};
window.__D = D;   // les tests peuvent modifier les données entre deux pages
const ok = (data, count) => ({ data, error: null, count });
const builder = t => { const st = { head: false, f: [], one: false };
  const run = () => { let rows = (D[t] || []).filter(r => st.f.every(f => f(r)));
    return { data: st.head ? null : st.one ? rows[0] || null : rows, error: null, count: rows.length }; };
  const b = new Proxy({}, { get: (_, k) => { if (k === 'then') return (a, c) => Promise.resolve(run()).then(a, c);
    return (...a) => { if (k === 'select' && a[1]?.head) st.head = true;
      if (k === 'single' || k === 'maybeSingle') st.one = true;
      if (k === 'neq') st.f.push(r => String(r[a[0]]) !== String(a[1]));
      if (k === 'eq') st.f.push(r => String(r[a[0]]) === String(a[1]));
      if (k === 'in') st.f.push(r => a[1].includes(r[a[0]]));
      return b; }; } });
  return b; };
const rpc = async n => n === 'current_user_role' ? ok('super_admin') : n === 'admin_search' ? ok({ quotes: [{ id: 'q1', label: 'DEV-001', sub: 'Bob' }], orders: [{ id: 'o1', label: 'CMD-001', sub: 'Awa' }] }) : n === 'admin_dashboard' ? ok({ revenue_month: 1, orders_pending: 1, sales_30d: [], recent_activity: [] }) : ok(null);
export const createClient = () => ({ auth: { onAuthStateChange() {}, signOut: async () => ({}), getSession: async () => ({ data: { session: { user: { email: 'a@t.l', id: 'u1' }, access_token: 't' } } }) },
  from: builder, rpc, channel: () => { const c = { on: () => c, subscribe: () => c }; return c; }, removeChannel() {}, storage: { from: () => ({}) } });
