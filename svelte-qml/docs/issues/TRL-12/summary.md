# Spec: Horizon desktop drag full groups by top bar

**Issue:** TRL-12 (spec) · **Design:** TRL-11 · **Parent proposal:** TRL-10
**Design contract:** [horizon-group-top-drag_design.md](../../artifacts/horizon-group-top-drag_design.md) · [mockup](../../artifacts/horizon-group-top-drag_mockup.html)

## Goal

Drag a whole pane/group by its top-bar spacer (grip) in `svelte-qml/examples/horizon`, with edge/tab-bar/root drop targets, cycle guards, cancel, and keyboard fallback. View mount identity (`Mount: 1`) survives moves.

## Target files

- `examples/horizon/Stage.svelte` — tab-bar spacer becomes group drag handle; extend `dragState` with `kind: 'group'`; reuse drop-hover/ghost/shake/reflow helpers.
- `examples/horizon/GroupContent.svelte` — nested pane grip starts group drag with groupId/paneId and accepts nested drop targets.
- `examples/horizon/App.svelte` — commit group relocation in `config.root` / `groupLayouts`; cycle guard; pane menu keyboard fallback; focus/live region.
- `examples/horizon/group-drag.js` — pure relocation + cycle guard helpers (`relocateGroup`, `isDescendantGroup`).
- `test/qml/tst_horizon_stage.qml` — extend suite with group-drag start/cancel, edge split move, tab-bar merge, invalid descendant drop, keyboard fallback.

## Contract

- **D1 Handle**: empty tab-bar spacer (`flex-1` between add-tab and pane actions) is the group drag handle. Pointerdown + >4px move starts drag; Escape/pointercancel cancels with zero config mutation.
- **D2 Ghost**: source pane opacity .55; ghost (accent border, panel fill, radius 10) follows pointer +30px, sized to source pane. No pane reflow until drop.
- **D3 Drop targets**: pane outer 25% edge splits target parent and moves whole group (all tabs, nested `groupLayouts`, active tab) to that side; target tab-bar inserts dragged tabs at active insertion index; workspace root edge places group at root edge. Invalid (self, descendant/cycle, insufficient min size) shows danger hint and 340ms shake on release, no mutation.
- **D4 Pure helper**: `relocateGroup(config, groupId, target)` + cycle guard in `examples/horizon/group-drag.js`, unit-testable.
- **D5 Keyboard/a11y**: pane menu adds Move Group Left / Move Group Right; focus returns to moved group active tab on drop/cancel; live region announces result; reduced/none motion skips ghost/transition transforms.
- **D6 Motion/mount**: drag ghost uses existing rAF lerp; drop commit uses existing reflow/ghost animations; `Mount: 1` preserved for moved views.

## State machine

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Armed: pointerdown on grip
    Armed --> Idle: pointerup <=4px
    Armed --> Dragging: move >4px
    Dragging --> Dragging: hover target valid/invalid
    Dragging --> Idle: Escape / pointercancel
    Dragging --> Commit: pointerup valid
    Dragging --> Reject: pointerup invalid
    Commit --> Idle: relocate + reflow
    Reject --> Idle: 340ms shake, no mutation
```

## Acceptance criteria

- test:node --test test/horizon-stage.test.mjs
- test:node --test test/portal-overlay.test.mjs
- test:node --test test/horizon-motion.test.mjs
- Group drag start: pointerdown on tab-bar spacer/grip then >4px move enters group drag; source dims 55%, ghost follows pointer +30px, no layout reflow during drag; Escape/pointercancel cancels without mutation.
- Group drop targets: pane edge splits target and moves whole group (tabs + nested groupLayouts + mount identity preserved), tab-bar center inserts tabs at active insertion index, root edge moves group to root edge; invalid/self/descendant drops rejected with danger feedback + 340ms shake.
- Keyboard/keyboard-focus fallback: move group left/right action in pane menu moves whole group; focus returns to active tab after drop/cancel; a11y live announcement; reduced-motion skips transforms.
- QML + web parity: same group drag behavior and tests covered in Qt stage suite and web build.
