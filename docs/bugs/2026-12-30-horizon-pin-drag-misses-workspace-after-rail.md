# Horizon pin-tab drag missed the workspace after the lens rail landed

**Status:** fixed, 2026-12-30.

## Symptom

`test_pinModalEnterAndDragToWorkspace` failed with `workspace shows external drop ghost`. The pin overlay opened and the tab drag started, but the workspace never painted `external-drop-ghost`.

## Root cause

- **Confirmed:** the stage suite moved the pointer to QML `stage` coordinates `(40, 300)`. After the lens rail, the workspace Stage's `getRect()` starts at `x=46`, so `computeExternalHover` saw `px = 40 - 46 = -6` and returned `null`.
- **Confirmed:** `handlePinDragMove` still reached the workspace `stageApi`; the drop hover rejected the point for being outside the stage.
- **Inferred:** the hardcoded `40` matched the old left edge before the rail inset the workbench.

## Fix

- `svelte-qml/test/qml/tst_horizon_stage.qml`: map a point inside `workspace-area` and use that for both `mouseMove` and `mouseRelease`.

## Verification

- `just horizon-check --stage --jobs 4` including `test_pinModalEnterAndDragToWorkspace`, plus 32 other App-shell QML cases: 41 passed, 0 failed.
- Did not re-run the full QML stage suite, which still includes the documented baseline failures `test_deeplyNestedGroupsRenderInteractAndCleanUp` and `test_keyboardDeleteSkipsExitClone`.

## Lesson

When a shell inset moves the workspace (rail, sidebars, compact overlay), drag tests must target mapped workspace coordinates, not a remembered pixel from the previous chrome.
