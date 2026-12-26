# Spec: svelte-qml parity — slice 2 dropdown / floating menu

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Depends on:** `sqml-parity-portal` (review PASS)  
**Status:** Review pass (strategist: next slice)

## Problem

Bits **Menus & Split** tab uses `DropdownMenu` inside `<portal>` with `resolveFloating` + `x`/`y` on the panel. Playground audit symptoms:

| Symptom | Target |
|--------|--------|
| Open Dropdown → Web page blank / console errors | Web |
| Menu panel empty, 0×0, or off-screen on QML | QML |
| Anchor flip/shift differs from solver expectations | Both (after measure fix) |

`Popover` / `Tooltip` share the same floating stack; fixes should apply via `#platform` + layout, not dropdown-only hacks.

## Root cause (confirmed in code review)

### A — `#platform` `getRect` (Web)

`src/platform-web.js` calls `getBoundingClientRect` on the argument. `DropdownMenu` passes **renderer nodes** (`contentEl`, `menuAnchor` from `{@attach}`), which expose geometry on **`.item`**, not on the node object. `getRect` returns `{0,0,0,0}` → `resolveFloating` stacks menus at padding/default coords and breaks dismiss hit-testing.

**QML** `getRect` already uses `node.item` (`src/platform.js`).

### B — Portal layout overwrites floating `x`/`y` (QML)

`flushLayout` sizes the portal host to stage, then `layoutSubtree(child, stageW, stageH, true)` for each portal child (`src/layout.js`). A menu panel is a **flex** root with `position:absolute` and Svelte-bound `x`/`y` attributes. `layoutSubtree` / `layoutFlex` treat it as a root flex box and **assign `item.x`/`item.y` from flex**, clobbering programmatic floating coordinates. Dialog-style fullscreen backdrops need the current pass; **anchored menus need a different path**.

### C — Measure timing

`attachMenu` runs `resolveFloating` on microtask + 16ms timeout before layout has assigned non-zero width/height to the panel (especially QML). First placement may be wrong until a **second pass** after layout/measure.

## Decisions

1. **`getRect` / `getViewport` contract:** Accept renderer nodes everywhere Layer 2 passes anchors: if `node.item` exists and has measurable geometry, measure that (Web: `item.getBoundingClientRect`; QML: unchanged). Add unit test; do not branch in each bit component.
2. **Portal floating layout (QML):** In the portal flush, detect floating panels: `layout.position === 'absolute'` **and** numeric `attributes.x` / `attributes.y`. Lay them out with explicit coords (measure panel, set `item.x`/`item.y` from attributes, then `layoutFlex` **inside** the panel box). Do not run root `layoutFlex` on them against full stage.
3. **Reposition hook:** After `flushLayout`, floating layers registered on open should re-run `resolveFloating` once dimensions are non-zero (shared helper in `floating.svelte.js` or `scheduleLayout` listener). `DropdownMenu`, `Popover`, `Tooltip` call the same helper.
4. **Portal slice 1 preserved:** Dropdown stays in `<portal>`; no revert to pre-logical-tree Web renderer behavior.

## Out of scope

- Splitter / `flex-1` height parity (slice 3)
- Context menu right-click (same components; covered if `DropdownMenu` fixed)
- Playwright package in repo (manual + headless node tests only)

## Acceptance criteria

| ID | Criterion |
|----|-----------|
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:platform-getrect-web` | `node --test test/dropdown-floating.test.mjs` — `getRect(rendererNode)` uses `.item` DOM rect on Web mock; non-zero when sized |
| `test:dropdown-qml-portal-layout` | Same file, layout mock — portal child with `absolute` + `attributes.x/y` keeps coords after `flushLayout`; `width`/`height` > 0 |
| `test:floating-solver-regression` | `node --test test/phase-1b.test.mjs` — existing `floating:` test still green |
| `test:unit` | `pnpm check` (full suite) |
| `test:qml-mounts` | `just test-qml-mounts` — full demo mount matrix + App tab tour under QV4 ([testing.md](../../testing.md), [ADR-0002](../../adr/0002-spread-attribute-integrity.md)) |
| `manual:bits-dropdown` | Web (`just web`) + QML (`just dev`): Bits → Menus & Split → Dropdown opens, shows items, select row updates `lastCommand`, page not blank; dismiss via outside click or item select |

## Implementation notes (Executor)

| Area | Files |
|------|--------|
| Platform | `src/platform-web.js` |
| Layout | `src/layout.js` (portal branch ~139–148) |
| Floating | `src/bits/behaviors/floating.svelte.js`, `DropdownMenu.svelte`, `Popover.svelte`, `Tooltip.svelte` |
| Tests | **New** `test/dropdown-floating.test.mjs` (platform + portal layout); extend only if needed |

**Sketch (portal QML):**

```js
// inside portal flush, per child:
if (isFloatingPortalChild(child)) {
  layoutFloatingPortalChild(child, stageW, stageH);
  continue;
}
layoutSubtree(child, stageW, stageH, true);
```

**Sketch (Web getRect):**

```js
const el = node?.item ?? node;
if (typeof el?.getBoundingClientRect === 'function') { ... }
```

## Data flow

```mermaid
flowchart TB
  subgraph bits [Bits.svelte]
    T[bindMenuTrigger → menuAnchor node]
    O[menuOpen toggle]
  end
  subgraph dm [DropdownMenu]
    P[portal + box x/y]
    RF[resolveFloating]
  end
  subgraph plat [#platform]
    GR[getRect anchor + panel]
    GV[getViewport]
  end
  subgraph lay [layout.js]
    PF[portal flush]
    LF[layoutFloatingPortalChild OR layoutSubtree]
  end
  O --> P
  T --> RF
  P --> RF
  RF --> GR
  RF --> GV
  P --> PF
  PF --> LF
  LF --> GR
```

## Related

- `docs/issues/sqml-parity-portal/summary.md`
- `test/phase-1b.test.mjs` (`floating:`)
- ADR-0001 `<portal>`