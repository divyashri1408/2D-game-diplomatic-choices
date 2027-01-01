# G0625 — Meridian Exchange

A single-screen 2D strategy game built with HTML5 Canvas (`960 × 540` logical playfield) and vanilla JavaScript. Trade **Grain**, **Ore**, and **Silk** and exchange **Intel** with three competing factions (**Ironclad Syndicate**, **Aurelia Republic**, and **Vesper Enclave**) to reach **1,000 Credits** or **80+ Trust** with all three factions before Cycle 12 ends.

## Files
- `index.html` — 3-row layout shell (reserved top stats/Retry bar, fitted `16:9` stage, reserved bottom instructions/readout bar), compact Level 1 HUD, and trade panel.
- `style.css` — Responsive dark theme with high-contrast faction nodes and tutorial highlight pulse.
- `game.js` — Single `requestAnimationFrame` loop, structured interactive objects with reset values, shared keyboard/pointer action dispatcher, `update(dt)` transaction processor, and win/loss detection.

## Controls & Bindings
| Input | Action |
| --- | --- |
| `1` / `2` / `3` or click faction node/tab | Select **Ironclad**, **Aurelia**, or **Vesper** |
| `G` or click **Trade Goods** / **Sell** | Sell 1 unit of the selected faction's favored resource |
| `I` or click **Share Intel** | Spend 1 Intel for `+15` Trust and `+20` Credits |
| `B` or click **Buy Intel** | Spend `45` Credits for `+1` Intel and reveal next cycle forecast |
| `N` or click **Next Cycle** | Advance to the next market cycle |
| `R` or click **Retry** | Full clean reset (clears held keys, pending tx, timers, and objects) |

## Level 1 Walkthrough & Verification Record

> **Environment note:** Automated browser playback (`chrome_devtools` MCP) and local HTTP servers (`python`/`node`) are unavailable in this session, so the steps below document the **code-verified** inputs and expected observed results. Open `index.html` directly in a browser to confirm visually and check **F12 → Console** for zero errors.

| Step | Input | Expected / Code-Verified Result | Status |
| --- | --- | --- | --- |
| **Fresh Load** | Open `G0625/index.html` | Start overlay displays **Meridian Exchange** over the `960 × 540` diplomatic archipelago canvas with corner markers (`0,0`, `960,0`, `0,540`, `960,540`). | Ready to verify in browser |
| **Start & First Hint** | Click **Start Game** | Overlay hides; compact HUD shows `LVL 1 • TUTORIAL`, `0 / 3`, `SCORE`, `00:00`; top bar shows `HAZARDS: STANDBY`. Pulsing amber ring + **`1. Click Ironclad`** hint appears on `ironclad` (`155, 132`). | Code-verified |
| **Complete Step 1 (Select)** | Click **Ironclad** or press `1` | `ironclad` transitions to `selected` state; first hint disappears automatically; progress updates to `1 / 3`; **Share Intel** pulses. | Code-verified |
| **Complete Step 2 (Intel)** | Press `I` or click **Share Intel** | Queues `pendingTx` (`available: 2, cost: 1`), processed once in `update(dt)`. Debits Intel `2 → 1`, Ironclad Trust `40 → 55`, Credits `300 → 320`, convoy + popup spawn, progress updates to `2 / 3`, **Sell Ore** pulses. | Code-verified |
| **Complete Step 3 (Trade)** | Press `G` or click **Sell Ore** | Sells `1` Ore (`5 → 4`), Credits increase by Ironclad's Ore price, Trust rises `+5`, tutorial completes (`3 / 3`), HUD switches to `LVL 1 • OPEN`, and `HAZARDS` switches to `ACTIVE`. | Code-verified |
| **Incorrect Action (Short)** | Attempt **Share Intel** (`I`) with `0` Intel (or **Buy Intel** with `< 45` CR) | Blocked in `processPendingTransaction()` with **zero debit**; spawns red `SHORT 1` popup and logs warning. | Code-verified |
| **Near Miss Click** | Click `2px` outside `ironclad` sprite radius (`183, 132`) | `hitTestObject()` returns `false`; no faction change or credit occurs. | Code-verified |
| **Restart** | Press `R` or click **Retry** | Resets `cycle` to `1`, `credits` to `300`, `goods` to `{8, 5, 3}`, `intel` to `2`, `tutorialStep` to `0`, `hazardsActive` to `false`, `runElapsed` to `0`, clears `heldKeys` and `pendingTx`, and restores all interactive objects to reset values. | Code-verified |
| **Winning Sequence** | Trade high-value goods & share/buy Intel across Ironclad, Aurelia, and Vesper until `Credits >= 1000` or all factions reach `80+` Trust | Triggers `endGame()` with explicit win reason (`Merchant Sovereign` or `Grand Accord`). Compact Level 1 HUD freezes `SCORE` and `TIME` at completion values. | Code-verified |

## DevTools Console Helpers
```js
G0625_checkCorners()            // Verify 960x540 pointer mapping at 2 viewport sizes
G0625_getObjects()              // Inspect position, shape, state, and reset values
G0625_getInputState()           // Confirm heldKeys & lastAction parity
G0625_testLevel1Transactions()  // Test exact cost vs. one unit short
G0625_verifyInteractions()      // Test valid click, near miss, held guard, double-credit lock
```

## Blockers Status
No code blockers found in `index.html`, `style.css`, or `game.js`. Once you confirm the table above in your browser with zero console errors, the project is ready for **Level 2**.
