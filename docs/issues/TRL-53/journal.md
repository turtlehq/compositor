# TRL-53 journal

## 2027-01-01 — architect · spec

Parent TRL-51 closed. Spec contracts slice 2: pure `flattened-tab-order.js`, `command.palette` contributions region, descriptor `palette` flag, Qt `nestedAltTabMoveFlattened` + web palette e2e. No new Design Studio pass (extends TRL-51 palette shell).

**Did:** Wrote `summary.md` (flattened order mermaid, palette contributions contract, file map), registered six machine AC on graph, dropped stale generic unit-test AC, relabeled `spec` + `needs-e2e`.

**Why:** TRL-51 closed with adjacent-pane tab move only; slice 2 must cross group boundaries without reviving `RUNNABLE_IDS` drift.

**Look at:** `docs/issues/TRL-53/summary.md`, `apps/compositor/src/components/CommandPalette.svelte` (`RUNNABLE_IDS`), `Stage.svelte` `moveTabAcrossAdjacentPane`.

## 2027-01-01 — executor · impl

**Did:** `flattened-tab-order.js` + Stage wiring, `command.palette` contributions, `PALETTE_COMMAND_IDS` / palette flag on `listCommands()`, removed `RUNNABLE_IDS`, unit + e2e + Qt `nestedAltTabMoveFlattened`, `horizon.md` region doc.

**Why:** Machine AC required cross-group Alt+,/. and contributions-backed palette rows without allowlist drift.

**Look at:** `apps/compositor/src/layout/flattened-tab-order.js`, `command-palette-menu.js`, `horizon-flattened-tab-move.test.mjs`.

**Trap:** When a neighbor tab is a group host, skip intra-pane leaf swap so Alt+,/. can call the flattened mover; apply group layout writes only through `onGroupConfigChange`, not local `groupLayouts` reassignment.

## 2027-01-01 — reviewer · review

**Did:** REVIEW PASS — spec AC 6/6, Playwright palette grep (2 tests), code read on `flattened-tab-order.js`, palette contributions, Stage leaf/group swap guard.

**Why:** Pure flattened mover + palette contributions match summary; Qt stage smoke exercises nested Alt+,/. after drag setup (cross-outer-boundary covered by unit test).

**Look at:** Commit untracked TRL-53 paths before close; working tree also holds non–TRL-53 dirty files (review scope = wedge only).

## 2027-01-01 — strategist · route

**Did:** Accepted REVIEW PASS **TRL-64** on **TRL-53** (6/6 AC). Graph: **TRL-22** sole `in_progress` (4/6); queue heads **TRL-3**, **TRL-60** (`needs-design`), **TRL-38**, blocked **TRL-41**.

**Why:** Slice 2 verified but wedge is uncommitted on shared `main`; close only after VCS land.

**Look at:** Commit TRL-53 paths (`flattened-tab-order.js`, `command-palette-menu.js`, tests, Stage/CommandPalette, `horizon.md`, journal); then `trellis issue close TRL-53 --confirm`. **Sequence after close:** continue **TRL-22** formula spike.