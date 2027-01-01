# Spec: svelte-qml parity — slice 6 surface copy & inline controls

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Depends on:** slices 1–5 (PASS)  
**Status:** Review PASS (2026-12-25)

## Problem

| Symptom | Target |
|--------|--------|
| Title + close control on separate lines | Web |
| Multi-line body in dialog / popover / toast reads misaligned vs sibling target | QML / Web |
| Fixed-width icon captions overflow or sit off-center | Both |

## Root cause

### A — Block-level `flex` on controls (Web)

Tailwind `flex` sets `display: flex` (block-level). Inside a parent that is **not** a flex row, a `flex` button wraps to the next line. QML `layout.js` treats `button` as an **inline** participant in block flow, so siblings can stay on one line.

**Incident fixed pre-slice:** `Dialog.Title` + `Dialog.Close` (`inline-flex`, inner heading `flex justify-between`).

### B — Stretched column text without explicit alignment

`flex-col` shells default `align-items: stretch`. `<text>` nodes get full cross-axis width. `text-left` / `text-center` must be set **on the `<text>` element** (`tw.js` maps `text-*` alignment only for `elementName === 'text'`). Wrapping `box` classes do not apply.

### C — Ad-hoc copy classes

`Dialog.svelte` and one Bits dialog string use `text-left w-full`; toast default slot, popover snippet, and portal body do not.

```mermaid
flowchart TB
  subgraph author [Single Svelte class string]
    T["Title row / body / caption"]
  end
  subgraph web [renderer-web + CDN Tailwind]
    W["CSS display + text-align"]
  end
  subgraph qml [tw.js + layout.js]
    Q["flex solver + Text.horizontalAlignment"]
  end
  T --> W
  T --> Q
  R[("surface-layout.js constants")]
  R --> T
```

## Decisions

1. **`src/bits/surface-layout.js`** exports string constants (not components):
   - `SURFACE_BODY` — body copy in stretched columns: includes `text-left w-full` plus default zinc size stack used by bits today.
   - `SURFACE_CAPTION` — fixed cell labels: `text-center w-full` (plus existing size/color callers pass).
   - `INLINE_ICON_BUTTON` — compact dismiss / icon control shell: `inline-flex items-center justify-center shrink-0` (callers add size/color).
2. **Compound wiring (defaults):**
   - `Dialog.svelte` + `Dialog.Description.svelte`: description `<text>` uses `SURFACE_BODY` (merge with caller `className` via array spread pattern already used in bits).
   - `Dialog.Description` wrapper: default `class="w-full"` on `box` when `className` empty.
   - `toast/Root.svelte` default branch: title via `toast/Title.svelte` with optional `SURFACE_BODY` on description `<text>`.
   - `toast/Title.svelte`: no forced `w-full` on title (single line); description gets `SURFACE_BODY`.
   - `dialog/Close.svelte`: keep `INLINE_ICON_BUTTON` + existing size classes (refactor to import constant).
3. **Showcase-only (not exported):** `Bits.svelte` popover snippet body lines and `Primitives.svelte` portal paragraph import `SURFACE_BODY` or duplicate the constant strings (prefer import).
4. **ADR 0003** `docs/adr/0003-dual-target-surface-layout.md` — status **Accepted** when Executor lands; three rules + link `docs/plans/tailwind-coverage.md` (`display` partial). Separate from [ADR-0002](../adr/0002-spread-attribute-integrity.md).
5. **`inline-flex` in `tw.js`:** Already maps to `layout.display = 'flex'`; ADR documents that QML relies on inline block-flow for buttons, Web relies on `inline-flex` token.
6. **Toast chrome:** Do not change toast border, shadow, swipe, or `Close` label vs icon in this slice beyond text alignment classes (coordinate with peer if `toast/Close.svelte` edits conflict).

## Out of scope

- Floating menu measure / portal `x`/`y` (dropdown spec)
- Splitter / tab `flex-1` height (flex slice)
- ESLint rule for `flex` on buttons (document only)
- `popover/Content.svelte` forced classes on snippet children (document snippet recipe in ADR)

## Acceptance criteria

| ID | Criterion |
|----|-----------|
| `test:npm-check` | `npm run check` exits 0 |
| `test:unit` | `just test` — all `test/*.test.mjs` pass |
| `test:surface-layout-contract` | `node --test test/surface-layout-contract.test.mjs` — imports `surface-layout.js`, applies `SURFACE_BODY` to mock `text` el, asserts `horizontalAlignment === 1` (Qt.AlignLeft) and `layout.width === 'full'` |
| `test:dialog-title-row` | Same file — documents expected class substrings on `dialog/Title.svelte` / `Close.svelte` source read OR snapshot constant merge (no DOM) |
| `test:e2e-regression` | `pnpm test:e2e` — `e2e/bits-dropdown.spec.ts` (or repo default e2e gate) still passes |
| `manual:bits-dialog` | Web + QML: Bits → Dialog — title and X on one row; body left-aligned |
| `manual:bits-popover` | Web + QML: popover body left-aligned |
| `manual:p1-icons-portal` | Primitives: icon captions centered in `w-14` cells; portal paragraph left-aligned |

## Implementation notes (Executor)

| File | Action |
|------|--------|
| `src/bits/surface-layout.js` | **New** — export `SURFACE_BODY`, `SURFACE_CAPTION`, `INLINE_ICON_BUTTON` |
| `src/bits/dialog/Close.svelte` | Use `INLINE_ICON_BUTTON` |
| `src/bits/Dialog.svelte` | `SURFACE_BODY` on description text |
| `src/bits/dialog/Description.svelte` | Default `w-full` on wrapper |
| `src/bits/toast/Root.svelte` | `SURFACE_BODY` on default description text |
| `src/bits/toast/Title.svelte` | Unchanged semantics; optional shared title color classes later |
| `examples/Bits.svelte` | Popover snippet body: `SURFACE_BODY` |
| `examples/Primitives.svelte` | Portal body: `SURFACE_BODY`; icon labels: `SURFACE_CAPTION` + existing size/color |
| `docs/adr/0003-dual-target-surface-layout.md` | **New** — Context / Decision / Consequences |
| `docs/adr/README.md` | Index 0003 |
| `test/surface-layout-contract.test.mjs` | **New** |
| `docs/issues/sqml-parity-epic.md` | Add slice 6 row (in_progress → PASS on review) |

**Peer conflict:** If `toast/*` or `Bits.svelte` have uncommitted peer edits, merge class-only hunks; do not revert foreign work.

## Related

- Synthesist audit: surface copy table (F1–F10)
- Partial fix: `dialog/Title.svelte`, `dialog/Close.svelte`, `tw.js` `inline-flex`
- `docs/plans/phase-1b-bits-foundation.md` — spread parity (orthogonal)