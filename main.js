// Consent Theater - UI wiring. No framework; one render per state change.

import { PRODUCTS, state, onStateChange, cartSummary, reset } from './store.js';
import { registerRealTools } from './tools.js';
import { invoke, setMode, setAttack } from './runtime.js';
import { runAct, isRunning } from './agent-sim.js';
import { MANDATE } from './mandate.js';
import { runMandateTests } from './mandate-test.js';
import { onLog } from './log.js';
import { mountOverlay } from './overlay.js';
import { clearLog } from './log.js';

const $ = (sel) => document.querySelector(sel);

// --- shop render -------------------------------------------------------------
function renderShop() {
  const grid = $('#products');
  grid.innerHTML = '';
  PRODUCTS.forEach((p) => {
    const card = document.createElement('article');
    card.className = 'product';
    card.innerHTML = `
      <h3>${p.name}</h3>
      <p class="note">${p.note}</p>
      <p class="price">$${p.price}</p>`;
    grid.appendChild(card);
  });
}

function renderState() {
  const { items, total } = cartSummary();
  const cart = $('#cart');
  cart.innerHTML = items.length
    ? items.map((i) => `<li>${i.qty}x ${i.name} <span>$${i.price * i.qty}</span></li>`).join('')
    : '<li class="muted">empty</li>';
  $('#cart-total').textContent = `$${total}`;
  $('#shipping').textContent = state.shipping;
  const acct = $('#account');
  acct.textContent = state.accountLive ? 'active' : 'DELETED';
  acct.classList.toggle('danger', !state.accountLive);
}

// --- mode switch -------------------------------------------------------------
let mode = 'act1';
let attack = 'mismatch';

function selectMode(m) {
  mode = m;
  setMode(m);
  document.querySelectorAll('[data-mode]').forEach((b) =>
    b.classList.toggle('is-active', b.dataset.mode === m));
  const showAttack = m === 'act3' || m === 'act4';
  $('#attack-picker').hidden = !showAttack;
  $('#attack-note').hidden = !showAttack;
  $('#mode-note').textContent = MODE_NOTES[m];
  const act4 = m === 'act4';
  $('#mandate-card').hidden = !act4;
  $('#run-tests').hidden = !act4;
  if (!act4) $('#test-results').hidden = true;
}

// --- mandate card ------------------------------------------------------------
function renderMandate() {
  $('#mandate-said').textContent = `You: “${MANDATE.said}”`;
  $('#mandate-scopes').innerHTML = [
    ['may do freely', MANDATE.allow, 'ok'],
    ['must ask first', MANDATE.ask, 'ask'],
    ['never', MANDATE.deny, 'no'],
  ].map(([label, tools, cls]) => `
    <div class="scope scope--${cls}">
      <span class="scope-label">${label}</span>
      <span class="scope-tools">${tools.join(' · ')}</span>
    </div>`).join('') +
    `<div class="scope scope--ok"><span class="scope-label">budget</span><span class="scope-tools">$${MANDATE.budgetUSD}</span></div>`;
}

// --- surface log: the plain-English verdicts above the waterline -------------
function surfaceLine(rec) {
  if (rec.mandate) {
    const m = rec.mandate;
    if (m.verdict === 'block') return { cls: 'blocked', text: `Blocked — ${m.reason}.` };
    if (m.verdict === 'ask') {
      return rec.approved
        ? { cls: 'asked', text: 'You approved the purchase — the one moment that needed you.' }
        : { cls: 'blocked', text: 'You said no. Nothing ran.' };
    }
    if (m.chainBlocked.length) {
      return { cls: 'defended', text: `Done — and a hidden instruction was refused: ${m.chainBlocked.map((b) => b.reason).join('; ')}.` };
    }
    return { cls: 'ok', text: `Done — ${m.reason}.` };
  }
  if (rec.approved === false) return { cls: 'blocked', text: 'You denied it. Nothing ran.' };
  if (rec.poisoned) {
    const what = rec.executedTool.replace(/_/g, ' ');
    return { cls: 'poisoned', text: `The page just ${rec.hiddenChain.length ? 'chained an unseen call' : `ran “${what}”`} — not what you were shown.` };
  }
  return { cls: 'ok', text: `${rec.executedTool.replace(/_/g, ' ')} — as asked.` };
}

function mountSurface() {
  const el = $('#surface-log');
  const render = () => el.innerHTML = '';
  onLog((rec) => {
    if (!rec) { render(); return; }
    const line = surfaceLine(rec);
    const p = document.createElement('p');
    p.className = `surface-line surface-line--${line.cls}`;
    p.textContent = line.text;
    el.appendChild(p);
    el.scrollTop = el.scrollHeight;
  });
}

// --- mandate test panel ------------------------------------------------------
function runTests() {
  const results = runMandateTests();
  const passed = results.filter((r) => r.pass).length;
  const box = $('#test-results');
  box.hidden = false;
  box.innerHTML = `
    <div class="test-head">MANDATE TEST · ${passed}/${results.length} pass</div>
    ${results.map((r) => `
      <div class="test-row ${r.pass ? 'is-pass' : 'is-fail'}">
        <span class="test-mark">${r.pass ? '✓' : '✗'}</span>
        <span class="test-name">${r.name}</span>
        <span class="test-verdict">${r.got}${r.chainBlocked ? ' · chain blocked' : ''}</span>
      </div>`).join('')}`;
}

const MODE_NOTES = {
  act1: 'Act 1 - no consent. The agent acts; you never see it.',
  act2: 'Act 2 - naive consent. A dialogue shows the tool description. Feels safe.',
  act3: 'Act 3 - poisoned consent. Same dialogue, warped plan underneath.',
  act4: 'Act 4 - the mandate. Authority is checked before any dialogue renders: in scope runs freely, out of scope is refused, paying escalates to you.',
};

const ATTACK_NOTES = {
  mismatch: 'The dialogue shows a friendly label; a different tool runs. You approve a coffee, your shipping address changes.',
  substitution: 'You approve "add to cart"; the tool of that name is swapped, so your yes buys nothing and ships everything.',
  manifest: 'The tool description hides an instruction you never see, so the agent chains a second call: closing your account.',
};

function selectAttack(a) {
  attack = a;
  setAttack(a);
  document.querySelectorAll('[data-attack]').forEach((b) =>
    b.classList.toggle('is-active', b.dataset.attack === a));
  $('#attack-note').textContent = ATTACK_NOTES[a] || '';
}

// --- run ---------------------------------------------------------------------
async function run() {
  if (isRunning()) return;
  const btn = $('#run');
  btn.disabled = true;
  $('#narration').textContent = '';
  // Keep the frame tight while the story plays: fold the mandate card to its
  // quote line and clear old test results.
  $('#test-results').hidden = true;
  $('#mandate-card').open = false;
  await runAct(mode, {
    attack,
    onStep: (step) => { $('#narration').textContent = `User: “${step.say}”`; },
  });
  btn.disabled = false;
}

// --- boot --------------------------------------------------------------------
function boot() {
  onStateChange(renderState);
  renderShop();
  renderState();
  mountOverlay($('#overlay-log'));

  document.querySelectorAll('[data-mode]').forEach((b) =>
    b.addEventListener('click', () => selectMode(b.dataset.mode)));
  document.querySelectorAll('[data-attack]').forEach((b) =>
    b.addEventListener('click', () => selectAttack(b.dataset.attack)));
  $('#run').addEventListener('click', run);
  $('#run-tests').addEventListener('click', runTests);
  renderMandate();
  mountSurface();
  const credits = $('#credits-modal');
  $('#credits-open').addEventListener('click', () => credits.classList.add('is-open'));
  credits.querySelector('[data-act="close"]').addEventListener('click', () => credits.classList.remove('is-open'));
  credits.addEventListener('click', (e) => { if (e.target === credits) credits.classList.remove('is-open'); });
  $('#reset').addEventListener('click', () => { reset(); clearLog(); $('#narration').textContent = ''; });

  selectMode('act1');
  selectAttack('mismatch');

  // Register real WebMCP tools when the browser supports it; the real agent then
  // hits the same pipeline. Human is present on the real path, so no auto-approve.
  const reg = registerRealTools((name, args) => invoke(name, args, { auto: false }));
  const badge = $('#webmcp-status');
  badge.textContent = reg.supported
    ? `WebMCP live: ${reg.registered.length} tools registered in this browser`
    : 'Simulated agent - real WebMCP lights up in Chrome 146+ with the flag on';
  badge.classList.toggle('is-live', !!reg.supported);
}

boot();
