# Spec: svelte-qml demo parity — slice 1 portal overlay contract

**Parent:** Strategist intake (2026-12-24 playground audit)  
**Status:** Review pass (strategist: next slice)  
**Scope:** Web + QML renderers, `overlay.js`, `layout.js` portal pass

## Problem

`<portal>` reparents layer-0 hosts to a root overlay. Web and QML diverge:

| Symptom | Target |
|--------|--------|
| `getFirstChild(null)` opening/closing `{#if}` portal | Web |
| Dialog/Popover open then blank or frozen UI | Web |
| Dismiss (button, Escape, outside click) unreliable | Web |
| Modal not viewport-centered | Web + QML |
| Backdrop text draws above modal chrome | QML |

## Root cause (confirmed)

**Web (`renderer-web.js`):** `insert()` early-returns after `overlay.appendChild(portal)` and never attaches the portal node to the **Svelte logical parent** (`DocumentFragment` / tree). DOM and renderer tree diverge; branch updates call `getFirstChild` on a null logical child.

**QML:** Logical tree is correct (`insert` → `attach` → overlay). Layout sizes `portal.item` to stage, but stacked children may lack z-order; `absolute inset-0` centring may use coordinates relative to the wrong box.

## Decision

1. **Web:** Portal `insert`/`remove`/`getParent`/`getFirstChild` must preserve the same invariants as `renderer.js` (logical tree first; DOM reparent in attach phase). Prefer mirroring the QML node-object model in `renderer-web.js` over portal-only patches.
2. **Overlay host:** Full stage bounds (`#app` / `stage`), `pointer-events: none` on host, `auto` on portal subtree (existing web rule; verify QML).
3. **Centering:** Portal subtree laid out at `stageW × stageH`; fullscreen backdrop uses flex centring or `absolute` + `inset-0` with anchors on QML, not manual x/y on the overlay root child.
4. **Z-index (QML):** Explicit ascending `z` on portal flow children (backdrop lowest, panel highest) or single flex stack; overlay host stays `z: 10000`.

## Out of scope (later slices)

- Matter elastic scroll (slice 5)
- Tasks/Bits flex height parity (slice 3)
- Slider drag (slice 4)
- Dropdown menu empty page (slice 2; may share portal fixes)

## Acceptance criteria

| ID | Criterion |
|----|-----------|
| `test:portal-web-lifecycle` | `node --test test/portal-overlay.test.mjs` — portal `{#if}` mount/unmount/remount without throw; portal remains child of logical parent while DOM parent is overlay |
| `test:portal-qml-layout` | Same file, QML mock path — portal host `width/height` == stage; centered panel within 2px of viewport center on Primitives fixture tree |
| `test:renderer-regression` | `node --test test/renderer-lifecycle.test.mjs` — still green |
| `test:unit` | `npm test` (existing suite) green |
| `manual:primitives` | P1: Open portal → centered card + dimmed backdrop; Dismiss closes; no console error on Web |
| `manual:bits` | Dialog opens, dismiss works, page not blank on Web |

## Implementation notes (Executor)

- **Files:** `src/renderer-web.js` (primary), `src/renderer.js` / `src/layout.js` (z + portal layout), `test/portal-overlay.test.mjs` (new).
- Reference: `renderer.js` `insert`, `detach`, `attach`, `getFirstChild` (logical `children` array).
- **Web migration sketch:** `createFragment()` returns `{ type:'fragment', children:[] }`; elements stay DOM nodes with `._sqNode` back-link OR wrap all nodes; `getFirstChild` uses logical children.
- **QML:** After `layoutFlex` on portal children, set `item.z` from DOM order or utility class `z-*` mapping.

## Related

- ADR-0001 Layer 0 `<portal>`
- Gotcha 2026-12-24 animate-spin (detach semantics; do not regress)