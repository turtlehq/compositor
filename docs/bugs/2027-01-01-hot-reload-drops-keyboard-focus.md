# Hot reload drops `Window.activeFocusItem`, disabling keyboard shortcuts

## Symptom
After a live QML hot reload (`main.qml` swapping `Host.qml`), global keyboard shortcuts (`⌘T`, `⌘Space`, `⌘,`, `⌘.`, `⌥X`, etc.) stopped firing in the running Qt window until the user manually clicked a focusable element.

## Root cause
Confirmed in `packages/svelte-qml/src/keys.js`:
1. Teardown in `followFocus` intentionally clears `listener.focused.focus = false` and `listener.focus = false` before destroying the old tree (preventing stale `Window.activeFocusItem` crashes), which leaves `Window.activeFocusItem === null`.
2. On the new mount, `followFocus` created the new `listener` with `focus: true` (which does not force active focus on an already-active window) and called `follow()`. Because `listener.focused` was `null` and `target === root`, the `else if (target !== root)` branch that calls `giveFocus(listener)` was skipped, leaving `Window.activeFocusItem` as `null` so `Keys.onPressed` never fired.

## Fix
- `packages/svelte-qml/src/keys.js`: in `followFocus`, call `if (!listener.focused) giveFocus(listener);` before `follow()` so the newly mounted keys listener re-claims active focus whenever nothing else holds it (preserving foreign/child focus when present).

## Verification
- `cd packages/svelte-qml && node scripts/horizon-check.mjs --stage test_hotReloadReleasesActiveFocus test_hotReloadThenModifierKeyDoesNotCrash test_superTSpawnsNewTab test_superSpaceOpensCommandPalette`
- `just verify-static`
