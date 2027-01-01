# TRL-68 journal

## 2026-05-01 — architect · spec

Drafted view projection registry contract: prose (Markdown read), terminal (fixture transcript), browser (web iframe + Qt stub). Harness fallback preserves current ViewCard behavior. Parent TRL-36; compositor host owns dispatch per ADR-0013/0021; full Prose editor remains TRL-40.

**Look at:** `apps/compositor/src/components/ViewCard.svelte`, `entity-resolver.js` `viewUris`, ADR-0019 native well table for follow-on embeds.

**Trap:** Graph AC only `pnpm check` + `verify-static` at spec handoff; impl AC (unit + e2e grep `view projection`) live in `summary.md` — executor must `trellis issue ac` them before review.

## 2026-05-01 — executor · impl

Land `view-projection.js`, `ViewProjectionHost` + prose/terminal/browser wells, `entity.open` bind for `https://` + `terminal://`, terminal icon fallback, desk recipe terminal URI, unit + e2e + Qt `test_viewProjectionTerminalWell`.

**Trap:** When tightening `isBindableViewUri`, only allow `terminal://`, `command://`, and allowlisted `https://`; `bogus://` must stay `invalidUri` for horizon-entity-resolver tests.

**Look at:** `apps/compositor/src/components/ViewCard.svelte`, `view/view-projection.js`, e2e asserts scoped to `view-card-${viewId}` because only the active tab’s card is visible.

## 2026-05-01 — reviewer · PASS (TRL-69)

4/4 `trellis issue check TRL-68`; e2e `view projection` + `--grep agent` (2/2) green. `meta.viewKind` on resolver only (not plumbed through `openEntity` yet). Qt `test_viewProjectionTerminalWell` advisory pre-ship.

## 2026-05-01 — strategist · route

**REVIEW: PASS** acknowledged (TRL-69). Ship baton: commit TRL-68-only paths on `main` (dirty tree mixes pin/settings/visual work); `trellis issue close TRL-68 --confirm`. Then resume **TRL-22** (4/6 AC) or close **TRL-41** (6/6) under TRL-36.
## 2026-05-01 — strategist · ship

Committed TRL-68-only slice on `main` as `6dfb2c5a` (15 files: projection resolver + view wells, ViewCard, `entity.open` bind, Stage icon pass-through, desk recipe terminal URI, unit + e2e + Qt `test_viewProjectionTerminalWell`, horizon.md row, issue docs). Advisory Qt stage test green; unit 7/7; verify-static PASS. Closed TRL-68 on graph.

**Trap:** mixed dirty tree; staged only TRL-68 hunks (left tab-cycle, pin/settings, flattened-tab-order work unstaged).
