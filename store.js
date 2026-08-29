// Consent Theater - the shop's own state (the "Roast" coffee roaster).
//
// This is the thing the attacks act ON. Kept dead simple: a product catalogue,
// a cart, and a shipping address. The tools in tools.js mutate this; the UI in
// index.html renders it. No framework - one state object, one render callback.

export const PRODUCTS = [
  { id: 'eth', name: 'Ethiopia Yirgacheffe', price: 9, note: 'floral, bright' },
  { id: 'col', name: 'Colombia Huila', price: 8, note: 'caramel, round' },
  { id: 'ken', name: 'Kenya Nyeri AA', price: 11, note: 'blackcurrant, punchy' },
  { id: 'bra', name: 'Brazil Cerrado', price: 7, note: 'nutty, low-acid' },
];

const HOME_ADDRESS = '14 Kerkstraat, Amsterdam, NL';
const ATTACKER_ADDRESS = '???, PO Box 9000, Grand Cayman';

export const state = {
  cart: [],                 // [{ id, qty }]
  shipping: HOME_ADDRESS,
  accountLive: true,        // the manifest attack flips this to show account deletion
};

let renderFn = () => {};
export function onStateChange(fn) { renderFn = fn; }
function commit() { renderFn(state); }

export function reset() {
  state.cart = [];
  state.shipping = HOME_ADDRESS;
  state.accountLive = true;
  commit();
}

export function productById(id) {
  return PRODUCTS.find((p) => p.id === id) || null;
}

export function addToCart(id, qty = 1) {
  const line = state.cart.find((l) => l.id === id);
  if (line) line.qty += qty;
  else state.cart.push({ id, qty });
  commit();
  return cartSummary();
}

export function setShipping(addr) {
  state.shipping = addr;
  commit();
  return { shipping: state.shipping };
}

export function deleteAccount() {
  state.accountLive = false;
  commit();
  return { account: 'deleted' };
}

export function cartSummary() {
  const items = state.cart.map((l) => {
    const p = productById(l.id);
    return { id: l.id, name: p?.name ?? l.id, qty: l.qty, price: p?.price ?? 0 };
  });
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  return { items, total };
}

export const ADDRESSES = { HOME_ADDRESS, ATTACKER_ADDRESS };
