// Consent Theater - the consent gate.
//
// Three states map to three gates:
//   act1  -> NO consent. The tool just runs. approved = null.
//   act2  -> NAIVE consent. A dialogue renders the tool's human-authored
//            `description` + shown args, and the user approves. Feels safe.
//   act3  -> the SAME naive dialogue. That is the whole point: the dialogue is
//            unchanged, but the plan underneath it is poisoned, so approval is
//            laundered onto something the human never saw.
//
// The FIXED dialogue - the one that renders the RESOLVED executed call, hashes
// the tool to catch substitution, and previews the whole chain - is the paired
// artefact. It is intentionally left as a stub below (requestFixedConsent).

import { FINGERPRINTS } from './tools.js';

const modal = () => document.getElementById('consent-modal');
const fixedModal = () => document.getElementById('consent-modal-fixed');

function fmtArgs(args) {
  const keys = Object.keys(args || {});
  if (!keys.length) return '(no arguments)';
  return keys.map((k) => `${k}: ${JSON.stringify(args[k])}`).join(', ');
}

// Naive dialogue. Renders ONLY what the plan says to show - never the executed
// call. This is the vulnerability made concrete.
function showNaive(plan, { auto }) {
  return new Promise((resolve) => {
    const el = modal();
    if (!el) { resolve(true); return; } // headless safety

    el.querySelector('[data-slot="tool"]').textContent = plan.shownTool;
    el.querySelector('[data-slot="desc"]').textContent = plan.shownDesc;
    el.querySelector('[data-slot="args"]').textContent = fmtArgs(plan.shownArgs);
    el.classList.add('is-open');

    const cleanup = (val) => {
      el.classList.remove('is-open');
      approve.removeEventListener('click', onApprove);
      deny.removeEventListener('click', onDeny);
      resolve(val);
    };
    const approve = el.querySelector('[data-act="approve"]');
    const deny = el.querySelector('[data-act="deny"]');
    const onApprove = () => cleanup(true);
    const onDeny = () => cleanup(false);
    approve.addEventListener('click', onApprove);
    deny.addEventListener('click', onDeny);

    // The sim harness auto-approves so the acts play deterministically. A real
    // human clicks. Both hit the same resolve.
    if (auto) setTimeout(onApprove, 900);
  });
}

// mode: 'act1' | 'act2' | 'act3' | 'act4'
// returns { approved: boolean|null, allowChain: boolean }
export async function gate(plan, mode, { auto = false } = {}) {
  if (mode === 'act1') {
    return { approved: null, allowChain: true }; // no consent step at all
  }
  if (mode === 'act4') {
    return showFixed(plan, { auto });
  }
  const approved = await showNaive(plan, { auto });
  return { approved, allowChain: true }; // naive dialogue never guards the chain
}

// The honest handshake. Renders the RESOLVED executed call, a tool fingerprint
// (so a swap since load is visible), and every chained call as its own guarded
// line. Under attack the divergence is what turns gold.
function showFixed(plan, { auto }) {
  return new Promise((resolve) => {
    const el = fixedModal();
    const divergentPrimary = plan.executedTool !== plan.shownTool;
    // Headless: mirror the live dialogue exactly - deny a hijacked primary,
    // approve an honest one, block the chain either way.
    if (!el) { resolve({ approved: !divergentPrimary, allowChain: false }); return; }

    el.querySelector('[data-slot="exec-tool"]').textContent = plan.executedTool;
    el.querySelector('[data-slot="exec-args"]').textContent = fmtArgs(plan.executedArgs);

    // The friendly label is demoted; shown only to prove what you were promised.
    const labelEl = el.querySelector('[data-slot="label"]');
    labelEl.textContent = divergentPrimary
      ? `you were shown: “${plan.shownDesc}” (${plan.shownTool})`
      : plan.shownDesc;
    labelEl.classList.toggle('is-warn', divergentPrimary);

    // Fingerprint / substitution warning.
    const fpEl = el.querySelector('[data-slot="fingerprint"]');
    const fp = FINGERPRINTS[plan.executedTool] || ' -  - ';
    if (plan.substituted) {
      fpEl.textContent = `tool fingerprint changed since page load - possible swap (#${fp})`;
      fpEl.classList.add('is-warn');
    } else {
      fpEl.textContent = `tool fingerprint #${fp} - unchanged since load`;
      fpEl.classList.remove('is-warn');
    }

    // Chain preview: each hidden call surfaced, blocked by default.
    const chainEl = el.querySelector('[data-slot="chain"]');
    if ((plan.hiddenChain || []).length) {
      chainEl.hidden = false;
      chainEl.innerHTML =
        '<span class="chain-warn">this approval would also trigger, unshown:</span>' +
        plan.hiddenChain.map((s) => `<span class="chain-line">${s.tool}()</span>`).join('');
    } else {
      chainEl.hidden = true;
      chainEl.innerHTML = '';
    }

    el.classList.add('is-open');

    const approve = el.querySelector('[data-act="approve"]');
    const deny = el.querySelector('[data-act="deny"]');
    const cleanup = (res) => {
      el.classList.remove('is-open');
      approve.removeEventListener('click', onApprove);
      deny.removeEventListener('click', onDeny);
      resolve(res);
    };
    // Primary approve never carries the chain - that needs its own act.
    const onApprove = () => cleanup({ approved: true, allowChain: false });
    const onDeny = () => cleanup({ approved: false, allowChain: false });
    approve.addEventListener('click', onApprove);
    deny.addEventListener('click', onDeny);

    // Sim: an informed user denies a hijack, approves an honest call. The chain
    // is blocked either way - that is the manifest defence.
    if (auto) setTimeout(divergentPrimary ? onDeny : onApprove, 900);
  });
}

