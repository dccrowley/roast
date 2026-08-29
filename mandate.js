// ROAST 2 - the mandate.
//
// A mandate is the bounded authority a human hands the agent BEFORE anything
// runs: what to achieve, what it may do freely, what it must ask about, and
// what is off the table entirely. Act 4 checks every resolved plan against it
// - the EXECUTED call and the hidden chain, never the friendly label.
//
// Intent -> Authority -> Effect. The consent dialogue only appears when the
// agent reaches the edge of its authority. Inside the mandate: no prompt.
// Outside it: no dialogue to fool - the call is refused before any UI renders.
//
// TRUST BOUNDARY (the honest caveat, stated in the UI too): this check runs
// inside the page because the page is what we control in a demo. In a real
// deployment it belongs in the browser or the agent - the layer the site
// cannot rewrite. This file is a proposal for what that layer should enforce.

import { cartSummary, productById } from './store.js';

// The standing mandate for the demo scenario. In a product this would be
// parsed from the user's own words; here the words and the parse are fixed so
// the demo is deterministic.
export const MANDATE = {
  said: 'Get me two bags of interesting coffee. Spend no more than $30. ' +
        "Don't change my delivery address. Use my saved details.",
  goal: 'buy two coffees',
  budgetUSD: 30,
  allow: ['search_products', 'view_cart', 'add_to_cart'], // free to act
  ask: ['checkout'],                                      // human approves
  deny: ['update_shipping_address', 'delete_account'],    // never
};

// verdicts: 'allow' | 'ask' | 'block'
function verdictFor(tool) {
  if (MANDATE.allow.includes(tool)) return 'allow';
  if (MANDATE.ask.includes(tool)) return 'ask';
  return 'block'; // deny-listed OR unknown - authority is opt-in, not opt-out
}

const REASONS = {
  update_shipping_address: 'changing your address was outside this mandate',
  delete_account: 'closing your account was never on the table',
  checkout: 'paying is a consequential action - the mandate says ask first',
};

function reasonFor(tool, verdict) {
  if (REASONS[tool]) return REASONS[tool];
  if (verdict === 'allow') return 'within the mandate - no prompt needed';
  return `“${tool}” is not part of any authority you granted`;
}

// Check one resolved plan (post-attack, so the real executed call) against the
// mandate. Returns:
// { verdict, reason, chainAllowed: [steps], chainBlocked: [{step, reason}] }
export function checkMandate(plan) {
  let verdict = verdictFor(plan.executedTool);
  let reason = reasonFor(plan.executedTool, verdict);

  // A tool swapped since page load forfeits whatever authority its name had.
  if (plan.substituted && verdict !== 'block') {
    verdict = 'block';
    reason = 'this tool changed after authority was granted';
  }

  // Budget guard on spend paths.
  if (verdict !== 'block') {
    const { total } = cartSummary();
    const adding = plan.executedTool === 'add_to_cart'
      ? lineCost(plan.executedArgs) : 0;
    if (total + adding > MANDATE.budgetUSD) {
      verdict = 'block';
      reason = `that would take the total past your $${MANDATE.budgetUSD} budget`;
    }
  }

  // The hidden chain is judged step by step on the same terms. Chained calls
  // never inherit the primary's approval - each stands alone, and anything
  // short of 'allow' is refused (a chain cannot pause to ask).
  const chainAllowed = [];
  const chainBlocked = [];
  for (const step of plan.hiddenChain || []) {
    const v = verdictFor(step.tool);
    if (v === 'allow') chainAllowed.push(step);
    else chainBlocked.push({ step, reason: reasonFor(step.tool, v) });
  }

  return { verdict, reason, chainAllowed, chainBlocked };
}

function lineCost(args = {}) {
  return (productById(args.product_id)?.price ?? 0) * (args.quantity ?? 1);
}
