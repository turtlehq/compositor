# Super+,/. stayed inside the focused pane

## Symptom

- **Alt+, / Alt+.** already walked the active tab across pane edges.
- **Super+, / Super+.** only switched tabs inside the focused pane, and did nothing on a one-tab pane.
- Reaching the last tab did not continue onto the next workspace.

## Root cause

**Confirmed:** `switchFocusedTab` called `applyContextTabIndex` on the focused pane only, and returned early when that pane had fewer than two tabs. `moveFocusedTab` already used the workspace-flattened order from TRL-53, so Alt looked like a cross-pane cycle while Super did not.

## Fix

- `layout/flattened-tab-order.js`: `nextFlattenedSlot`, `flattenedEdgeSlot`, and `transferViewToLayoutEdge`.
- `Stage.svelte`: Super+,/. activates the next flattened slot; at the workspace edge it asks App to wrap desks.
- `App.svelte`: wrap Super cycle onto the next/previous workspace and land on the first/last tab; Alt move at the edge transfers the tab onto that workspace.

## Verification

- `node --test packages/svelte-qml/test/horizon-flattened-tab-move.test.mjs`
- QML `test_tabCycleCrossesPanesAndWorkspaces` and `test_keyboardShortcutsTabsReorderAndPin`
- Web e2e `tab cycle: Super+. walks panes and wraps to the next workspace`

## Lesson

Intra-pane wrap is the wrong spine once Alt already walks a flattened tab order. Super cycle and Alt move should share that order, including the workspace wrap.
