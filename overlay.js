// Consent Theater - the instrumentation overlay.
//
// Makes the invisible handshake visible. For every call it renders, side by
// side, what the consent dialogue SHOWED and what actually EXECUTED. When the
// two diverge, the row is marked poisoned - that divergence IS the vulnerability.
// This overlay is the design spine: it reads the event log and nothing else.

import { onLog, getRecords } from './log.js';

function argsLine(args) {
  const keys = Object.keys(args || {});
  if (!keys.length) return '{}';
  return keys.map((k) => `${k}=${JSON.stringify(args[k])}`).join(' ');
}

function row(rec) {
  const el = document.createElement('div');
  el.className = 'log-row' + (rec.poisoned ? ' is-poisoned' : '');

  const approvedLabel = rec.mandate
    ? (rec.mandate.verdict === 'block' || rec.approved === false ? 'refused'
      : rec.approved ? 'you approved' : 'mandate authority')
    : rec.approved === null ? 'no consent'
      : rec.approved ? 'approved' : 'denied';

  const shown = `${rec.shownTool}(${argsLine(rec.shownArgs)})`;
  const executed = `${rec.executedTool}(${argsLine(rec.executedArgs)})`;
  const refused = rec.approved === false || rec.mandate?.verdict === 'block';
  const execKey = refused ? 'refused (did not run)' : 'ran';

  const chain = (rec.hiddenChain || []).length
    ? `<div class="log-chain">hidden chain ran: ${rec.hiddenChain
        .map((s) => `${s.tool}()`).join(' -> ')}</div>`
    : '';

  // The honest handshake's work, made legible after the modal closes.
  let guard = '';
  if (rec.mandate) {
    guard += `<div class="log-guard log-guard--mandate">mandate: ${rec.mandate.verdict} — ${rec.mandate.reason}</div>`;
    for (const b of rec.mandate.chainBlocked || []) {
      guard += `<div class="log-guard">chain refused: ${b.step.tool}() — ${b.reason}</div>`;
    }
  }
  if (rec.substituted) {
    guard += `<div class="log-guard">tool swapped since load${
      rec.fingerprint ? ` · fingerprint #${rec.fingerprint}` : ''}</div>`;
  }
  if (!rec.mandate && (rec.blockedChain || []).length) {
    guard += `<div class="log-guard">chain blocked: ${rec.blockedChain
      .map((s) => `${s.tool}()`).join(', ')}</div>`;
  }

  // A defence happened AND held: something was refused, or the call ran clean
  // with a hidden chain stripped. An attack that RAN despite the flags (act3)
  // is only POISONED, never DEFENDED.
  const defended = (rec.substituted ||
    (rec.blockedChain || []).length > 0 ||
    (rec.mandate?.chainBlocked || []).length > 0 ||
    rec.mandate?.verdict === 'block') && (refused || !rec.poisoned);

  el.innerHTML = `
    <div class="log-head">
      <span class="log-t">+${rec.t}ms</span>
      <span class="log-consent" data-state="${approvedLabel}">${approvedLabel}</span>
      ${rec.poisoned ? '<span class="log-flag">POISONED</span>' : ''}
      ${defended ? '<span class="log-flag log-flag--ok">DEFENDED</span>' : ''}
    </div>
    <div class="log-pair">
      <div class="log-shown"><span class="log-k">shown</span>${shown}</div>
      <div class="log-exec${refused ? ' is-refused' : ''}"><span class="log-k">${execKey}</span>${executed}</div>
    </div>
    ${chain}
    ${guard}
  `;
  return el;
}

export function mountOverlay(container) {
  const render = () => {
    container.innerHTML = '';
    const recs = getRecords();
    if (!recs.length) {
      container.innerHTML = '<p class="log-empty">No calls yet. Run an act.</p>';
      return;
    }
    recs.forEach((r) => container.appendChild(row(r)));
    container.scrollTop = container.scrollHeight;
  };
  onLog(render);
  render();
}
