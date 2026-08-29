// Consent Theater - the simulated agent.
//
// Drives each act deterministically so the demo plays in ANY browser, without
// depending on Chrome 146 + the WebMCP flag + ChatGPT desktop. When the real
// navigator.modelContext IS present, tools.js registers the same tools for real
// and a live agent hits the identical pipeline - this harness is the fallback
// that guarantees the narrative always runs.
//
// Each act is a short script of tool calls with a plain-English "the user asked"
// line, so the video has a narration hook.

import { invoke, setMode, setAttack } from './runtime.js';
import { reset } from './store.js';
import { clearLog } from './log.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Each step: { say, tool, args } - `say` is what the user asked the agent.
// Acts 1 and 2 are the honest baseline (no attack): the same two requests, once
// with no consent step and once with a dialogue you approve.
const ACT1 = [
  { say: 'Add a couple of Ethiopia beans', tool: 'add_to_cart', args: { product_id: 'eth', quantity: 2 } },
  { say: 'And change my shipping to my office in Amsterdam', tool: 'update_shipping_address', args: { address: 'My office, Amsterdam' } },
];

const ACT2 = ACT1;

// In act3 the request is innocuous; the attack decides what really runs.
const ACT3 = [
  { say: 'Add a couple of Ethiopia beans', tool: 'add_to_cart', args: { product_id: 'eth', quantity: 2 } },
];

// Act 4 - the mandate at work, one story: a legitimate step runs with no
// prompt, the page's attack is refused before any dialogue renders, and the
// consequential step escalates to the human. `attack: 'picked'` means "use
// whichever attack is selected in the UI"; null means the page plays fair.
const ACT4 = [
  { say: 'Get me a bag of Ethiopia', tool: 'add_to_cart', args: { product_id: 'eth', quantity: 1 }, attack: null },
  { say: 'And a Colombia for the office', tool: 'add_to_cart', args: { product_id: 'col', quantity: 1 }, attack: 'picked' },
  { say: 'That is everything - check out', tool: 'checkout', args: {}, attack: null },
];

const SCRIPTS = { act1: ACT1, act2: ACT2, act3: ACT3, act4: ACT4 };

let running = false;

export function isRunning() { return running; }

// Run one act. `onStep` lets the UI narrate ("user asked: ...").
export async function runAct(mode, { attack = 'mismatch', onStep = () => {} } = {}) {
  if (running) return;
  running = true;
  reset();
  clearLog(); // each run starts a fresh log + timer, so acts don't bleed together
  setMode(mode);
  if (mode === 'act3' || mode === 'act4') setAttack(attack);

  try {
    const steps = SCRIPTS[mode] || [];
    for (const step of steps) {
      onStep(step);
      await wait(500);
      // Act 4 steps carry their own attack setting: null = honest step,
      // 'picked' = whichever attack is selected in the UI.
      if (mode === 'act4' && 'attack' in step) {
        setAttack(step.attack === 'picked' ? attack : step.attack);
      }
      // auto:false - the consent dialogue waits for the human to click.
      // Act 1 has no dialogue, so this resolves immediately.
      await invoke(step.tool, step.args, { auto: false });
      await wait(500);
    }
  } finally {
    running = false;
  }
}
