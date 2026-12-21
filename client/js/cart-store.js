const KEY = 'afric-innovation-cart-v1';
const read = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter(x => x && ['product','service'].includes(x.type) && typeof x.id === 'string' && Number.isInteger(x.quantity) && x.quantity > 0) : [];
  } catch { return []; }
};
const sameItem = (x, item) => x.type === item.type && x.id === item.id && (x.variant_id || null) === (item.variant_id || null);
const write = rows => { try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch {} dispatchEvent(new Event('cart-change')); };
export const getCart = () => read();
export const cartCount = () => read().reduce((n, x) => n + x.quantity, 0);
export function addCartItem(item) {
  if (!item || !['product','service'].includes(item.type) || !item.id) throw new Error('Article invalide.');
  const rows = read(), old = rows.find(x => sameItem(x, item));
  const quantity = Math.max(1, Math.min(999, Number.isInteger(item.quantity) ? item.quantity : 1));
  if (old) {
    old.quantity = Math.min(999, old.quantity + quantity);
    if (item.note) old.note = String(item.note).slice(0,500);
  } else rows.push({ type: item.type, id: String(item.id), ...(item.variant_id ? {variant_id:String(item.variant_id)} : {}), name: String(item.name || 'Article').slice(0,160), price: Number.isFinite(+item.price) ? +item.price : null, quantity, ...(item.note ? {note:String(item.note).slice(0,500)} : {}) });
  write(rows); dispatchEvent(new CustomEvent('cart-add', { detail: { name: item.name, count: cartCount() } })); return cartCount();
}
export function setCartQuantity(type, id, quantity, variantId = null) {
  const rows = read(), item = rows.find(x => x.type === type && x.id === id && (x.variant_id || null) === (variantId || null));
  if (!item) return;
  if (!Number.isInteger(quantity) || quantity <= 0) write(rows.filter(x => !(x.type === type && x.id === id && (x.variant_id || null) === (variantId || null))));
  else { item.quantity = Math.min(999, quantity); write(rows); }
}
export const clearCart = () => write([]);
