# Spec: svelte-qml parity — slice 5 scroll (elastic)

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Proposal:** `docs/issues/sqml-parity-scroll/proposal.md`  
**Depends on:** `sqml-parity-controls` (Review PASS)  
**Status:** Review PASS (strategist route)

## Problem

| Symptom | Target |
| -------- | ------ |
| P1 `<scroll>` and `overflow-y-auto` regions stop hard at bounds on QML | Rubber-band overscroll (Matter-like feel, MVP) |
| Wheel at top/bottom feels "dead" vs Web/macOS | Visible resistance + snap-back |

Web already uses DOM `overflow: auto` (`renderer-web.js`); **this slice is QML-first**. Web must not regress.

## Data flow

```mermaid
flowchart LR
  WH[WheelHandler] --> SP[scroll-physics.js]
  SP --> FL[Flickable contentY/X]
  FL --> BB[DragAndOvershootBounds]
  SNAP[Idle snap-back anim] --> FL
  WH --> SNAP
```

## Root cause (code)

1. **`boundsBehavior: Flickable.StopAtBounds`** on `<scroll>` (`renderer.js`) and `ensureScrollView` (`tw.js`).
2. **`bindFlickableWheel`** clamps `contentY` / `contentX` to `[0, max]` — wheel never overshoots even if bounds behavior changed.

```1426:1448:src/tw.js
// Wheel handler hard-clamps at bounds (no rubber band).
fl.contentY = Math.max(0, Math.min(fl.contentY - dy, maxY));
```

## Decisions

1. **No Matter C++ in this wedge.** Ship **JS rubber-band** on existing `Flickable` scroll views; record native Matter adapter as follow-up (`docs/plans/architecture-roadmap.md` §2.2).
2. **Touch / flick:** Set `boundsBehavior` to `Flickable.DragAndOvershootBounds` on all svelte-qml Flickables (`<scroll>` + `ensureScrollView`).
3. **Wheel / trackpad:** New pure module `src/scroll-physics.js` with testable `applyRubberBandDelta(pos, min, max, delta, options)` (resistance past bounds, cap overshoot distance). `bindFlickableWheel` uses it instead of hard clamp.
4. **Snap-back:** When wheel overshoot leaves `contentY` outside `[0, maxY]`, spring back on idle (~120ms no wheel) via short `NumberAnimation` on `contentY`/`contentX` OR equivalent single-frame decay loop; touch overshoot uses Qt bounds behavior.
5. **Fixtures:** P1 `<scroll>` (`examples/Primitives.svelte`), Tasks column (`overflow-y-auto`), App tab body scroll — no demo markup changes unless a test requires a stable selector.
6. **Regression:** Existing dropdown e2e unchanged.

## Out of scope

- Matter C++ integrator, 120 Hz trackpad inertia, horizontal rubber-band on every axis combo
- `scroll-snap`, virtualized lists
- New Playwright scroll gesture test (manual QML for feel)

## Acceptance criteria

| ID | Criterion |
| ---- | --------- |
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:scroll-rubber-band` | `node --test test/scroll-rubber-band.test.mjs` — at min/max, delta produces capped overshoot; in-range unchanged |
| `test:wheel-mock` | Same file or `test/scroll-wheel-mock.test.mjs` — mock Flickable: after `bindFlickableWheel` wiring (or exported handler), top-of-list wheel-up yields `contentY < 0` then snap back within timeout |
| `test:e2e-regression` | `pnpm test:e2e` — `e2e/bits-dropdown.spec.ts` passes |
| `manual:p1-scroll` | QML: P1 → drag `<scroll>` past end + wheel at top/bottom shows rubber band |
| `manual:tasks-scroll` | QML: Tasks tab list overscrolls at bottom |

## Implementation notes (Executor)

| File | Notes |
| ---- | ----- |
| `src/scroll-physics.js` | **New.** Export `applyRubberBandDelta`, constants (`MAX_OVERSHOOT`, resistance factor). No Qt import. |
| `src/tw.js` | `ensureScrollView` boundsBehavior; refactor `bindFlickableWheel` to use scroll-physics + optional snap-back timer/animation |
| `src/renderer.js` | `<scroll>` Flickable boundsBehavior match `ensureScrollView` |
| `test/scroll-rubber-band.test.mjs` | **New.** Pure math + optional wheel mock |

## Related

- `docs/adr/0001-layered-architecture-and-primitive-contract.md` — `<scroll>` Matter adapter (future)
- `test/tw-layout.test.mjs` — scroll layout sync (do not break `contentHeight` flush)