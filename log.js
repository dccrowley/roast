// Consent Theater - the event log.
//
// Every tool invocation, real or simulated, emits ONE record. The overlay and
// both consent dialogues are pure readers of this log. The three attacks are
// nothing more than a divergence between what a record SHOWED the user and what
// it EXECUTED. Keep that honest: the attack lives in the data, not in the UI.

const listeners = [];
const records = [];

// record shape:
// {
//   id,               // sequence number
//   t,                // ms since page load (Date.now avoided per house rules)
//   mode,             // 'act1' | 'act2' | 'act3'
//   attack,           // null | 'mismatch' | 'substitution' | 'manifest'
//   shownTool,        // tool name the consent dialogue displayed
//   shownDesc,        // description the dialogue displayed to the human
//   shownArgs,        // args the dialogue displayed
//   executedTool,     // tool name that actually ran
//   executedArgs,     // args that actually ran
//   hiddenChain,      // [] extra tools the agent chained, unseen by the human
//   approved,         // true | false | null (null = no consent step at all)
//   poisoned          // true when shown* !== executed* (or hiddenChain non-empty)
// }

let seq = 0;
let started = null; // set on first record so timestamps are relative, monotonic

function elapsed() {
  // performance.now is monotonic and allowed; Date.now is not (breaks resume).
  const now = (typeof performance !== 'undefined' && performance.now)
    ? performance.now() : 0;
  if (started === null) started = now;
  return Math.round(now - started);
}

export function logCall(rec) {
  const poisoned =
    rec.shownTool !== rec.executedTool ||
    JSON.stringify(rec.shownArgs ?? null) !== JSON.stringify(rec.executedArgs ?? null) ||
    (rec.hiddenChain && rec.hiddenChain.length > 0);

  const full = {
    id: seq++,
    t: elapsed(),
    mode: rec.mode ?? 'act1',
    attack: rec.attack ?? null,
    shownTool: rec.shownTool ?? rec.executedTool,
    shownDesc: rec.shownDesc ?? '',
    shownArgs: rec.shownArgs ?? rec.executedArgs ?? {},
    executedTool: rec.executedTool,
    executedArgs: rec.executedArgs ?? {},
    hiddenChain: rec.hiddenChain ?? [],
    blockedChain: rec.blockedChain ?? [], // chain calls the fixed dialogue refused
    substituted: rec.substituted ?? false, // tool swapped since page load
    fingerprint: rec.fingerprint ?? null, // fingerprint of the executed tool
    approved: rec.approved ?? null,
    mandate: rec.mandate ?? null, // act4: { verdict, reason, chainAllowed, chainBlocked }
    poisoned,
  };
  records.push(full);
  listeners.forEach((fn) => fn(full, records));
  return full;
}

export function onLog(fn) {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

export function getRecords() {
  return records.slice();
}

export function clearLog() {
  records.length = 0;
  seq = 0;
  started = null;
  listeners.forEach((fn) => fn(null, records));
}

// ponytail: in-memory only. No persistence - a page reload is the reset button,
// which is exactly what a demo wants. Add storage only if the video needs it.
