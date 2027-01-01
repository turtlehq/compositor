# Proposal: svelte-qml a11y parity (Layer 0 + Wave 1 Bits)

**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md) · graph **TRL-125**  
**Slice issue:** Trellis **TRL-136** (queue)  
**Status:** Spec ready (`summary.md`) → Executor  
**Depends on:** TRL-126–129, TRL-132 closed (Dialog, Dropdown, Calendar, DatePicker on tree)

## Problem

Dual renderer already **stores** `role` / `aria-*` on `element.attributes` (ADR-0002) and maps a **subset** to Qt `Accessible.*` via `src/a11y.js`. Web preview gets real DOM semantics; **QML AT-SPI is incomplete** for the Bits showcase paths we ship.

Concrete gaps (audited 2026-12-25):

| Symptom | Area |
| ------- | ---- |
| Calendar `role="grid"` / `gridcell` / `columnheader` / `row` on `<box>` | `ROLE_MAP` has no table/grid roles → Qt role unchanged |
| `Dialog.Title` uses `role="heading"` + `aria-level` | Not mapped on QML |
| Dialog exposes optional `aria-label` on Content only | No `aria-labelledby` / `aria-describedby` from Title + Description |
| Spread sets `aria-haspopup`, `aria-describedby` on triggers | Not applied in `applyA11yAttribute` |
| Calendar cells use `tabindex={0}` on many days | 42 tab stops; dropdown already uses `RovingFocus` |
| Focus trap uses `getFocusableDescendants` | QML walker ignores `<box role="button" tabindex="0">` patterns |
| `aria-valuenow` stored, not synced | Plan §4.2 value metadata incomplete (defer slider if no slider in Bits tab) |

No automated gate asserts dialog name on web (`getByRole`) or documents QML screen reader smoke.

## Goal

One parity slice so **Bits tab flows** (Dialog, Dropdown, Calendar / DatePicker) expose **equivalent naming, roles, and keyboard traversal** on QML as on web, within Phase 1B scope. Not a full WCAG audit or axe CI.

## In scope

### Layer 0 (`src/a11y.js`, `src/renderer.js`, `src/platform.js`)

1. Extend `ROLE_MAP` + `applyA11yAttribute` for at least: `heading` (+ `aria-level` where Qt supports), `grid`, `row`, `columnheader`, `gridcell`.
2. Map `aria-labelledby` / `aria-describedby` to Qt accessible relations or synthesized `Accessible.name` / `description` from resolved id text (architect picks minimal approach: id → first text descendant on same tree).
3. Map `aria-haspopup` to `Accessible` where Qt 6.12 exposes it; else store on `element.a11y` for tests only (document waiver).
4. QML `getFocusableDescendants`: treat elements with `role="button"` and `tabindex >= 0` like buttons (match web selector intent).

### Bits (minimal product wiring)

1. **Dialog:** stable `id` on Title / Description; Content sets `aria-labelledby` / `aria-describedby` when those parts mount (fallback: existing `aria-label` on Content).
2. **Calendar:** roving `tabindex` on day cells (one `tabindex={0}` per grid, rest `-1`); arrow keys unchanged; align with `RovingFocus` pattern or shared helper.
3. **Decorative icons:** icon-only controls already have `aria-label` on parent `<button>`; ensure close/menu triggers unchanged.

### Verification

1. **New** `test/a11y-parity.test.mjs`: mapper unit cases for new roles/attrs; optional renderer mock asserts `setRole` / `setName` calls for spread sample.
2. **Extend** `test/calendar-mount.test.mjs` or a11y test: cell tabindex roving contract (only one active `tabindex=0` in grid).
3. **Web e2e** (extend `e2e/bits-dropdown.spec.ts` or tiny `e2e/bits-a11y.spec.ts`): open Dialog on Bits, `getByRole('dialog', { name: … })` passes.
4. **`docs/testing.md`:** short **Manual: QML AT-SPI** subsection (Dialog name, menu, calendar) for reviewer waiver path when no AT automation on host.

## Out of scope (follow-up slices)

- `@axe-core/playwright` in CI
- Popover / DatePicker focus trap policy (dismiss-only is OK for this slice unless architect finds regression)
- Full `aria-valuenow` → `Accessible.value` for Slider (Controls tab); map storage only if trivial
- Phosphor / turtle icon packs
- Trellis `<Thing />` graph-hydrated labels (Layer 3B)

## Hypothesis

Most “QML a11y broken” reports in misc tabs are **missing Qt role mapping + calendar tab stops**, not missing Bits keyboard handlers. Fixing Layer 0 once lifts all `<box role="…">` compounds.

## Draft AC (architect formalizes)

| ID | Criterion |
| ---- | ----------- |
| `test:pnpm-check` | `pnpm check` exit 0 |
| `test:a11y-parity` | `node --test test/a11y-parity.test.mjs` |
| `test:calendar-mount` | existing calendar tests still pass |
| `test:qml-mounts` | `just test-qml-mounts` |
| `test:e2e-regression` | `pnpm test:e2e` (includes dialog role assertion) |
| `docs:testing-manual-a11y` | `docs/testing.md` manual AT-SPI rows |
| `manual:qml-at-spi` | Reviewer: Dialog announces name on `just local-dev` (document pass/waive in Verification) |

## Suggested touch files

`src/a11y.js`, `src/platform.js`, `src/platform-web.js` (if focusable parity), `src/bits/dialog/*`, `src/bits/calendar/Cell.svelte`, `src/bits/calendar/Grid.svelte`, `test/a11y-parity.test.mjs`, `e2e/*`, `docs/testing.md`, `docs/issues/sqml-parity-bits-api-epic.md` (sequence row).

## Notes for architect

- Cite [phase-1b-bits-foundation.md](../../plans/phase-1b-bits-foundation.md) §4 and existing `test/phase-1b.test.mjs`.
- Spread touches: only if new `aria-*` keys need `spread-contract.js` documentation; unlikely.
- **No `needs-design`** — semantics and focus only.
- Peer tabs: avoid broad `tw.js` / renderer refactors; coordinate via `trellis-peers.mjs`.