# Horizon QML stage: nested pane menu and keyboard-delete clone already fail at efc940b4

**Status:** open, confirmed at `efc940b4` and still present after TRL-22 `a4d47210`. Not a TRL-22 regression.

## Symptom

`just horizon-check --stage --jobs 1` fails two named cases:

- `test_deeplyNestedGroupsRenderInteractAndCleanUp` at `tst_horizon_stage.qml` line 1886: after `mouseClick` on the deep `group-menu-gp-` button, `group-menu-new-tab` never appears within 1000 ms.
- `test_keyboardDeleteSkipsExitClone` at line 773: Delete removes `tab-v-notes`, but `tab-exit-clone-v-notes` is still mounted after 40 ms. The test expects no clone.

## Root cause

- **Confirmed:** both failures reproduce on the `efc940b4` Horizon sources, before the formula-sheet live loop. Covering formula click targets were removed in `a4d47210`; the nested-menu failure remained with the committed App, and with HEAD App.
- **Confirmed:** `spawnTabExitClones` in `Stage.svelte` ignores `cause` and always spawns when tab motion is not snapped. That implementation is unchanged from `efc940b4`.
- **Inferred:** the nested-menu miss is a QML hit-test or portal-open problem at depth 2, not a formula-sheet curve change. The keyboard-clone miss is a missing host skip for keyboard close, which TRL-25 may later own as `pointerOnly` / cause gating. This spike does not start that sweep.

## Fix

None in TRL-22. Documented so the TRL-27 gate does not treat these as new formula-runtime failures.

## Verification

- `just horizon-check --stage --jobs 1 test_deeplyNestedGroupsRenderInteractAndCleanUp test_keyboardDeleteSkipsExitClone` on current TRL-22 sources: 2 failed
- Same command after swapping Horizon sources to `efc940b4`: 2 failed, same lines
- `test_formulaSheetLiveEditInvalidFallbackAndReset`: 3 passed, 0 failed after the QML path stopped using covering buttons
- Not run: a dedicated nested-menu hit-test dump, or a keyboard-close animation trace

## Lesson

When a Horizon QML suite is red during an unrelated spike, rebuild the named failures against the claimed-clean baseline before changing motion or chrome. Record the baseline in `docs/bugs/` so a later full-gate run does not reopen the same two cases as fresh regressions.
