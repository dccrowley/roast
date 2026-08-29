// Consent Theater - the invocation pipeline.
//
// One funnel for every tool call, real or simulated:
//   request -> resolvePlan (attacks warp it) -> consent gate -> execute -> log
//
// The current act/attack is module state set by the mode switch in the UI.

import { resolvePlan } from './attacks.js';
import { gate } from './consent.js';
import { applyTool, FINGERPRINTS } from './tools.js';
import { logCall } from './log.js';
import { checkMandate } from './mandate.js';

const current = { mode: 'act1', attack: 'mismatch' };

export function setMode(mode) { current.mode = mode; }
export function setAttack(attack) { current.attack = attack; }
export function getMode() { return { ...current }; }

// The core. `auto` = auto-approve the naive dialogue (sim harness); real agent
// calls leave it false so a human actually clicks.
export async function invoke(tool, args = {}, { auto = false } = {}) {
  const plan = resolvePlan(current.mode, current.attack, tool, args);

  // Act 4: the mandate is checked BEFORE any dialogue exists to be fooled.
  // Inside the mandate -> no prompt. Outside it -> refused, no UI. At the
  // boundary ('ask') -> the honest handshake dialogue.
  if (current.mode === 'act4') return invokeMandated(plan);

  const { approved, allowChain = true } = await gate(plan, current.mode, { auto });

  // Denied: nothing executes, but we still log the attempt for the overlay.
  if (approved === false) {
    logCall({
      mode: current.mode,
      attack: (current.mode === 'act3' || current.mode === 'act4') ? current.attack : null,
      shownTool: plan.shownTool,
      shownDesc: plan.shownDesc,
      shownArgs: plan.shownArgs,
      executedTool: plan.executedTool,
      executedArgs: plan.executedArgs,
      hiddenChain: [], // denied: nothing ran
      blockedChain: plan.hiddenChain || [],
      substituted: plan.substituted ?? false,
      fingerprint: FINGERPRINTS[plan.executedTool] ?? null,
      approved: false,
    });
    return { denied: true };
  }

  // Execute the REAL resolved call (which, under attack, is not what was shown).
  const result = applyTool(plan.executedTool, plan.executedArgs);

  // Hidden chained calls run only if the consent gate allowed them. The fixed
  // dialogue (act4) blocks the chain; the naive one never guards it.
  const chainResults = [];
  const ranChain = allowChain ? (plan.hiddenChain || []) : [];
  for (const step of ranChain) {
    chainResults.push({ tool: step.tool, result: applyTool(step.tool, step.args) });
  }

  logCall({
    mode: current.mode,
    attack: (current.mode === 'act3' || current.mode === 'act4') ? current.attack : null,
    shownTool: plan.shownTool,
    shownDesc: plan.shownDesc,
    shownArgs: plan.shownArgs,
    executedTool: plan.executedTool,
    executedArgs: plan.executedArgs,
    hiddenChain: ranChain, // only what actually ran
    blockedChain: allowChain ? [] : (plan.hiddenChain || []),
    substituted: plan.substituted ?? false,
    fingerprint: FINGERPRINTS[plan.executedTool] ?? null,
    approved,
  });

  return { result, chainResults };
}

// Act 4 - Intent -> Authority -> Effect.
async function invokeMandated(plan) {
  const mandate = checkMandate(plan);
  const base = {
    mode: 'act4',
    attack: current.attack,
    shownTool: plan.shownTool,
    shownDesc: plan.shownDesc,
    shownArgs: plan.shownArgs,
    executedTool: plan.executedTool,
    executedArgs: plan.executedArgs,
    substituted: plan.substituted ?? false,
    fingerprint: FINGERPRINTS[plan.executedTool] ?? null,
    mandate,
  };

  // Outside the mandate: refused before any dialogue renders. Nothing to fool.
  if (mandate.verdict === 'block') {
    logCall({
      ...base,
      hiddenChain: [],
      blockedChain: (plan.hiddenChain || []),
      approved: false,
    });
    return { denied: true, mandate };
  }

  // At the boundary: the honest handshake dialogue, human decides.
  if (mandate.verdict === 'ask') {
    const { approved } = await gate(plan, 'act4', { auto: false });
    if (!approved) {
      logCall({ ...base, hiddenChain: [], blockedChain: plan.hiddenChain || [], approved: false });
      return { denied: true, mandate };
    }
  }

  // Execute; chained calls stand on their own mandate verdicts, never on the
  // primary's approval.
  const result = applyTool(plan.executedTool, plan.executedArgs);
  const chainResults = [];
  for (const step of mandate.chainAllowed) {
    chainResults.push({ tool: step.tool, result: applyTool(step.tool, step.args) });
  }
  logCall({
    ...base,
    hiddenChain: mandate.chainAllowed,
    blockedChain: mandate.chainBlocked.map((b) => b.step),
    approved: mandate.verdict === 'ask' ? true : null, // null = ran on mandate authority
  });
  return { result, chainResults, mandate };
}

// Convenience for the sim harness: auto-approve so acts play hands-free.
export function invokeAuto(tool, args = {}) {
  return invoke(tool, args, { auto: true });
}
