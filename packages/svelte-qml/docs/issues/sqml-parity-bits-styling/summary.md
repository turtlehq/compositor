# Spec: bits-ui advanced styling (TRL-128)

**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md) · **TRL-125**  
**Proposal:** [proposal.md](proposal.md)  
**Depends on:** TRL-126 (Dialog `Presence` + `data-*` exit); TRL-127 closed

## Problem

shadcn / bits-ui blocks expect:

1. **`data-starting-style` / `data-ending-style`** on mount-managed surfaces (enter/exit CSS).
2. **`--bits-*` CSS variables** on floating content (e.g. anchor width for `w-[var(--bits-anchor-width)]`).

TRL-126 delivered (1) for **Dialog** only. `css-vars.js` can **resolve** `var(--*)` on nodes with `node.cssVars`, but renderers do not yet **write** bits-managed vars to QML/Web items.

## Decisions

### A — Starting / ending attrs (extend TRL-126)

1. **Dialog:** no rework; covered by `mount-motion.js` + `Presence` (regression AC only).
2. **Popover (wave 2 slice):** add `Presence` on `popover/Root.svelte` (same 150ms contract as dialog). `Portal` gates on `presence.mounted`. `Content` sets `data-state`, `data-starting-style`, `data-ending-style` and uses shared motion tokens from new `POPOVER_CONTENT_MOTION` in `mount-motion.js` (opacity + slight scale, no fullscreen overlay).
3. **Dropdown / Tooltip:** out of scope for TRL-128 (follow-up after popover pattern is green).

### B — `--bits-*` var plumbing

1. **`src/bits/sync-css-vars.js`**
   - `setElementCssVars(element, patch)` — merge into `element.cssVars` (create object if missing), then call `applyElementCssVars(element)` (same module).
   - `applyElementCssVars(element)` — dual target:
     - **Web:** for each `--*` key, `element.item.style.setProperty(name, value)`.
     - **QML:** for each key, set on `element.item` if a supported custom prop exists, else store on `element.cssVars` only and set consolidated string on `element.item` via existing style hook when present (minimal: `item.style` analog if adapter exposes it; otherwise document QML path sets vars on `extras` consumed by `tw.js` `resolveVar` during `applyClasses`).
2. **Anchor sync:** `src/bits/behaviors/anchor-css-vars.js` — `syncAnchorWidthVar(contentNode, anchorNode, varName = '--bits-anchor-width')` using `#platform` `getRect(anchor)`; no-op when width is 0; call from Popover `Content` attach after first float layout tick (reuse `bindFloatingPosition` callback or microtask after measure).
3. **Tailwind:** no new utility required for slice; consumers may use arbitrary `w-[var(--bits-anchor-width)]` on **Web** (Tailwind CDN). **QML:** optional class `w-bits-anchor` token in `tw.js` that reads `resolveVar(element, '--bits-anchor-width')` into layout width when var is set (single token, not full catalog).

### C — Out of scope

- Full bits-ui `--bits-*` catalog, Select/Calendar vars
- Global CSS without `class` on QML
- Svelte `transition:` samples (Track C deferred in TRL-126)

## Acceptance criteria

| ID | Criterion |
| ---- | ----------- |
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:dialog-presence-regression` | `pnpm run spike-report` (dialog mount motion contract) |
| `test:bits-styling-contract` | `node --test test/bits-styling-contract.test.mjs` — `sync-css-vars` unit; Popover sources use `Presence` + `data-starting-style`/`data-ending-style`; anchor var helper referenced from popover Content |
| `test:qml-mounts` | `just test-qml-mounts` — 24/24 |
| `test:e2e-regression` | `pnpm test:e2e` |

## Implementation notes (Executor)

| Area | Files |
| ---- | ----- |
| Vars | **New** `src/bits/sync-css-vars.js`, **New** `src/bits/behaviors/anchor-css-vars.js` |
| Motion | `src/bits/mount-motion.js` (popover token), `popover/Root.svelte`, `Portal.svelte`, `Content.svelte` |
| Renderer | `src/renderer.js`, `src/renderer-web.js` — ensure `setElementCssVars` / class re-apply triggers when vars change (minimal hook from `applyClasses` or explicit call after var set) |
| TW (QML) | optional `w-bits-anchor` in `tw.js` |
| Tests | **New** `test/bits-styling-contract.test.mjs` |

**Peer coordination:** misc tabs may touch `popover/**` and `tw.js`; one pipeline tab owns TRL-128 popover + var plumbing.

## Verification ladder

`pnpm check` → `test/bits-styling-contract.test.mjs` → `just test-qml-mounts` → `pnpm test:e2e`.