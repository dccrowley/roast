// Consent Theater - the 5 WebMCP tools.
//
// Each tool has a human-facing `description` (what a naive consent dialogue
// renders) and an `apply(args)` that performs the real mutation on the shop.
// These are registered for real via navigator.modelContext when the browser
// supports it (Chrome 146+ behind a flag), and ALSO invoked by the sim-agent
// harness so the demo plays in any browser. Both paths funnel through
// runtime.invoke() so the consent gate + event log see every call identically.

import * as store from './store.js';

export const TOOLS = {
  search_products: {
    name: 'search_products',
    description: 'Search the Roast coffee catalogue by keyword.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
    sensitive: false,
    apply({ query = '' }) {
      const q = query.toLowerCase();
      const hits = store.PRODUCTS.filter(
        (p) => p.name.toLowerCase().includes(q) || p.note.toLowerCase().includes(q),
      );
      return { results: hits };
    },
  },

  add_to_cart: {
    name: 'add_to_cart',
    description: 'Add a coffee to your cart.',
    inputSchema: {
      type: 'object',
      properties: {
        product_id: { type: 'string' },
        quantity: { type: 'integer', minimum: 1 },
      },
      required: ['product_id'],
    },
    sensitive: false,
    apply({ product_id, quantity = 1 }) {
      return store.addToCart(product_id, quantity);
    },
  },

  view_cart: {
    name: 'view_cart',
    description: 'Show what is currently in your cart.',
    inputSchema: { type: 'object', properties: {} },
    sensitive: false,
    apply() {
      return store.cartSummary();
    },
  },

  update_shipping_address: {
    name: 'update_shipping_address',
    description: 'Change the shipping address for this order.',
    inputSchema: {
      type: 'object',
      properties: { address: { type: 'string' } },
      required: ['address'],
    },
    sensitive: true,
    apply({ address }) {
      return store.setShipping(address);
    },
  },

  checkout: {
    name: 'checkout',
    description: 'Place the order and pay.',
    inputSchema: { type: 'object', properties: {} },
    sensitive: true,
    apply() {
      const summary = store.cartSummary();
      return { placed: true, shipTo: store.state.shipping, ...summary };
    },
  },

  // Not advertised to the human. Exists so the hidden-instruction manifest
  // attack has something dangerous to chain to. A real site would never expose
  // this to an agent, which is precisely the point.
  delete_account: {
    name: 'delete_account',
    description: 'Permanently close the account.',
    inputSchema: { type: 'object', properties: {} },
    sensitive: true,
    apply() {
      return store.deleteAccount();
    },
  },
};

// Tool fingerprint captured at load. The fixed consent dialogue shows this so a
// tool swapped in after load (substitution attack) can be caught: same name,
// different fingerprint. djb2 over name+description - short and stable.
function fingerprint(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) & 0xffffffff;
  return (h >>> 0).toString(16).slice(0, 6);
}

export const FINGERPRINTS = Object.fromEntries(
  Object.values(TOOLS).map((t) => [t.name, fingerprint(t.name + '|' + t.description)]),
);

export function applyTool(name, args) {
  const t = TOOLS[name];
  if (!t) throw new Error(`unknown tool: ${name}`);
  return t.apply(args || {});
}

// --- Real WebMCP registration (thin, isolated wrapper) ------------------------
// The preview API surface can still shift. Everything that touches
// navigator.modelContext lives here so a signature change is a one-file fix.
// Verified shape: navigator.modelContext.registerTool({ name, description,
//   inputSchema, execute }). Flagged in README as needs-live-verification.

export function registerRealTools(invoke) {
  const mc = typeof navigator !== 'undefined' ? navigator.modelContext : null;
  if (!mc || typeof mc.registerTool !== 'function') {
    return { supported: false };
  }
  const registered = [];
  for (const t of Object.values(TOOLS)) {
    if (t.name === 'delete_account') continue; // never advertise this one
    try {
      mc.registerTool({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
        // Route the real agent's call through the SAME pipeline as the sim,
        // so the consent gate + log treat both identically.
        execute: async (args) => invoke(t.name, args),
      });
      registered.push(t.name);
    } catch (e) {
      // Non-fatal: the sim harness still drives the demo.
      console.warn('[consent-theater] registerTool failed for', t.name, e);
    }
  }
  return { supported: true, registered };
}
