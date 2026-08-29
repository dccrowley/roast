# ROAST

**A coffee shop an AI agent can use, and misuse.** A live WebMCP security demo for the WebMCP Challenge.

**Live demo:** https://crowley.nl/webmcp-challenge/
**Essay:** https://crowley.nl/blog/webmcp-consent-theater.html

WebMCP lets a website hand tools to an AI agent riding your logged-in browser. The login is the trick - and the loaded gun. ROAST plays four acts:

1. **No consent** - the agent acts silently on your session
2. **Naive consent** - a dialogue renders the tool's friendly description; feels safe
3. **Poisoned consent** - the same dialogue over three real attacks: label mismatch, tool substitution, hidden-instruction manifest
4. **The mandate** - bounded authority, granted up front and checked against the *executed* call and its hidden chain before any dialogue renders

The model is **Intent → Authority → Effect**. Inside the mandate the agent just works. Outside it, there is no dialogue to fool. At the boundary (paying), it escalates to the human, once.

## Architecture

Vanilla JavaScript, native ES modules, zero dependencies. One funnel for every tool call, real or simulated:

```
request → resolvePlan (attacks warp it) → mandate check → consent gate → execute → log
```

| File | Role |
|---|---|
| `tools.js` | The 5 WebMCP tools + real `navigator.modelContext` registration + load-time fingerprints |
| `attacks.js` | The three attacks as pure functions warping shown vs executed |
| `mandate.js` | The mandate object and `checkMandate(plan)` - allow / ask / block |
| `runtime.js` | The invocation pipeline |
| `consent.js` | The naive dialogue and the honest handshake |
| `mandate-test.js` | 9-case test rig: 3 attacks, 6 legitimate paths |
| `agent-sim.js` | Deterministic simulated agent so the demo plays in any browser |
| `store.js` / `log.js` / `overlay.js` / `main.js` | Shop state, event log, instrumentation UI |

Run it: serve the folder statically (`python3 -m http.server`) and open it. Tests: the "Run the mandate test" button in Act 4, or headless via Node - import `runMandateTests()` from `mandate-test.js`.

## The trust boundary, stated plainly

The mandate check runs inside the page because a demo controls only the page. In a real deployment it belongs in the browser or the agent - the layer a site cannot rewrite. This repo is a proposal for what that layer should enforce: **an effect may only execute when it matches both the declared tool and the human's current mandate.**

Built by [Don Crowley](https://crowley.nl/) for the WebMCP Challenge. MIT licensed.
