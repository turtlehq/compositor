# Proposal: svelte-qml parity — slice 2 dropdown / floating menu

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Status:** Queued for architect  
**Depends on:** `sqml-parity-portal` (PASS)

## Problem (from playground audit)

| Symptom | Target |
|--------|--------|
| Opening Dropdown on Bits → Web blank or broken page | Web |
| Dropdown menu content missing or clipped on QML | QML |
| Menu anchor / flip / viewport shift wrong vs Web | Both |

Portal overlay contract (slice 1) may have fixed shared `{#if}` crashes; dropdown still exercises **Floating UI**, **anchor binding** (`bindMenuTrigger`), and **non-portal** popover layers.

## Hypothesis

- Web: separate code path from `<portal>` (positioned layer under `#app` or partial portal); lifecycle or `display:none` / zero-size container.
- QML: `computeFloatingPosition` + layout not syncing menu panel size; or menu detached when `open` toggles.

## In scope

- `examples/Bits.svelte` DropdownMenu on "Menus & Split" tab
- `src/bits/DropdownMenu.svelte` (and related: Floating, DismissableLayer)
- `src/floating.js`, `src/layout.js` (if measure/anchor)
- Tests: headless open/close + position assertions (extend `phase-1b` or new `test/dropdown-floating.test.mjs`)

## Out of scope

- Flex height / splitter (slice 3)
- Command palette keyboard (unless same root cause)

## Success (draft AC for architect)

- `test:dropdown-web-open` — menu opens without throw; trigger still visible; at least one item in DOM/QML tree
- `test:dropdown-qml-position` — panel intersects viewport; not 0×0 when open
- `manual:bits-dropdown` — Web + QML: open Dropdown, select item, page usable

## Suggested files

`src/bits/DropdownMenu.svelte`, `src/floating.js`, `src/renderer-web.js` / `src/renderer.js` (anchor attrs), `test/phase-1b.test.mjs`