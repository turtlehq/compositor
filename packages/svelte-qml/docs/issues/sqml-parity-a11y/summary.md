# Spec: Layer 0 + Bits a11y parity (TRL-136)

**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md) · **TRL-125**  
**Proposal:** [proposal.md](proposal.md)  
**Depends on:** ADR-0002, [phase-1b-bits-foundation.md](../../plans/phase-1b-bits-foundation.md) §4

## Problem

Web inherits DOM `role` / `aria-*`. QML maps only a partial `ROLE_MAP` in `src/a11y.js`, so calendar grid semantics, dialog headings, and several `aria-*` spreads do not reach Qt `Accessible.*`. Calendar exposes too many tab stops. Focus trap omits `role="button"` boxes.

## Decisions

### D1 — Qt role enum extensions

Add to `ROLE_MAP` (verify numeric values against host Qt 6.x like existing comment in `a11y.js`):

| `role` | Qt intent |
| ------ | --------- |
| `heading` | `Accessible.Heading` |
| `grid` | `Accessible.Table` |
| `row` | `Accessible.Row` |
| `columnheader` | `Accessible.ColumnHeader` |
| `gridcell` | `Accessible.Cell` |

### D2 — `aria-labelledby` / `aria-describedby` on QML

1. **Id registry:** `renderer.js` maintains `Map<id, element>` updated on `setAttribute('id', …)` / remove / destroy. IDs are unique per tree (Bits demo responsibility).
2. **Resolution:** When `aria-labelledby` or `aria-describedby` is set on an element, split space-separated ids, walk each target element’s **text descendants** (same helper as `syncText`), join with space, call `Accessible.name` / `Accessible.description` on the **referencing** element (the dialog surface). Store resolved strings on `element.a11y` for tests.
3. **Re-sync:** When label source text changes or id attribute moves, re-run resolution for any element listing that id (minimal: re-run on any `setAttribute` on id or text sync under registered ids; full graph walk acceptable for slice size).
4. **Web:** unchanged (native attributes).

**Dialog wiring:** `dialog/context` holds `titleId` / `descriptionId` (`$state`, set from `Title` / `Description` on mount). `Content` sets `aria-labelledby` / `aria-describedby` when ids exist. `Bits.svelte` may **remove** redundant `aria-label` on Content when title id supplies the name (e2e still expects dialog name **"Bits Dialog"**).

### D3 — `aria-haspopup`

If Qt 6.12 `Accessible` exposes a popup flag on the item, set it for `true` / `menu` / `dialog` string values. If not available on bridge, persist on `element.a11y.haspopup` only and document in `docs/testing.md` waiver; spread-contract attrs must not throw.

### D4 — Calendar roving tabindex

`Calendar.Root` owns active day id (or cell key) in context. `Cell` binds `tabindex={active ? 0 : -1}`; first available non-disabled day is active on mount/month change. Arrow keyboard in `calendar-move-focus.js` unchanged. Do not add 42× `tabindex=0`.

### D5 — Focusable descendants (QML)

Extend `getFocusableDescendants` in `platform.js`: include elements where `(name === 'button') OR (attributes.role === 'button' && Number(tabindex ?? 0) >= 0) OR (tabindex >= 0)` and not disabled. Mirror intent in `platform-web.js` if web querySelector misses `div[role=button]`.

## Out of scope

Per proposal: axe CI, popover trap, slider `Accessible.value`, icon packs, Layer 3B `<Thing />`.

## Acceptance criteria

| ID | Criterion | Check |
| ---- | ----------- | ----- |
| `test:pnpm-check` | Full unit gate green | `pnpm check` |
| `test:a11y-parity` | Role map includes grid/heading/cell; labelledby resolution sets name; haspopup stored or bridged | `node --test test/a11y-parity.test.mjs` |
| `test:calendar-mount` | Calendar source/mount tests pass; at most one `tabindex={0}` pattern per grid in Cell source contract | `node --test test/calendar-mount.test.mjs` |
| `test:phase-1b-a11y` | Existing `phase-1b` a11y test still passes | part of `pnpm check` |
| `test:qml-mounts` | Offscreen mount matrix | `just test-qml-mounts` |
| `test:e2e-dialog-a11y` | Bits dialog exposes accessible name | `pnpm test:e2e` (extend existing spec or add `e2e/bits-a11y.spec.ts`) |
| `docs:testing-manual-a11y` | Manual AT-SPI steps for Dialog, Dropdown menu, Calendar | `docs/testing.md` subsection |

**Reviewer manual:** `manual:qml-at-spi` — on Qt host with AT-SPI, open Bits Dialog; confirm spoken name matches title. Waive with host note if no AT on reviewer machine.

## Implementation map (Executor)

| Area | Files |
| ---- | ----- |
| Mapper | `src/a11y.js` — roles, labelledby/describedby/haspopup |
| Registry + resolve hooks | `src/renderer.js` — id map, call resolve on labelledby + text sync |
| Focus | `src/platform.js`, maybe `src/platform-web.js` |
| Dialog | `src/bits/dialog/context.svelte.js`, `Title.svelte`, `Description.svelte`, `Content.svelte`, `examples/Bits.svelte` |
| Calendar | `src/bits/calendar/context.svelte.js`, `Cell.svelte`, `Root.svelte` |
| Tests | `test/a11y-parity.test.mjs`, extend `test/calendar-mount.test.mjs` |
| E2E | `e2e/bits-dropdown.spec.ts` or new spec |
| Docs | `docs/testing.md` |

**Coordination:** touch only above; no `tw.js` unless `aria-[` variant bug found. Run spread tests if `renderer.js` `setAttribute` order changes.

## Verification ladder

Executor → Reviewer: `pnpm check`, `trellis issue check TRL-136 --path ~/turtle/os`, defer `just test-qml-mounts` / e2e to reviewer if Qt/Playwright host-dependent.