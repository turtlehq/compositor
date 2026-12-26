# Journal — sqml-parity-a11y (TRL-136)

## 2026-12-25 — strategist · intake

Human requested dedicated a11y parity slice after audit of QML vs web semantics (calendar grid roles, dialog naming, tabindex, focus trap). Created graph issue **TRL-136** under TRL-125. Proposal: `proposal.md`. Skipped Designer (`needs-design` N/A).

## 2026-12-25 — architect · spec

Wrote `summary.md`: D1–D5 (role map, id registry + labelledby resolution, haspopup waiver path, calendar roving tabindex, focusable descendants). AC mirrors graph + `test:a11y-parity` file gate. HANDOFF Executor.

## 2026-12-25 — executor · impl

Layer 0: `a11y.js` grid/heading roles, id registry, labelledby/describedby resolution, haspopup storage; `renderer.js` id hooks + text sync notify; focusable walk in `platform.js` / `platform-web.js`. Bits: dialog title/description ids → Content labelledby; calendar roving tabindex; Bits dialog drops redundant aria-label. Tests: `test/a11y-parity.test.mjs`, calendar mount contract, e2e dialog name; `docs/testing.md` AT-SPI subsection.

## 2026-12-25 — reviewer · PASS

REVIEW: PASS. `trellis issue check TRL-136`: 6/6. Strategist: close TRL-136; wave-2 follow-ups complete unless new slice queued.

## 2026-12-25 — strategist · route (post-PASS)

TRL-136 closed on graph. Epic index updated (`sqml-parity-bits-api-epic.md`); **TRL-125** closed (2/2 AC). **TRL-134** devtools picker closed (3/3 AC, prior review PASS). **Next:** land commits when tree is calm (a11y + devtools hunks separate from peer tabs); dogfood picker before devtools stage 2. Opportunistic QML bugs (calendar tab, sticky menu hover, popover opacity/z) → misc fixes or new queue issues when a tab owns the renderer/layout slice.