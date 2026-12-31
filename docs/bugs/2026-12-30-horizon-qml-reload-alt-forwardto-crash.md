# Horizon QML hot reload crashes on the next modifier key

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

The Qt Horizon window (`qml examples/horizon/main.qml -- --devtools ...`) dies with `SIGSEGV` a few seconds after launch, or later when a modifier key is pressed after a hot reload. The 2026-12-30 14:03 crash lived 8 seconds: `dist/horizon-devtools` rebuilt at launch, the host remounted, then `-[QNSView(Keys) flagsChanged:]` delivered a modifier event. The same `QQuickKeysAttached::keyPressed` stack appears in several earlier `qml` crash reports from that day.

Crash site: `EXC_BAD_ACCESS` at a small address inside `QQuickKeysAttached::keyPressed`, which walks `Keys.forwardTo` and calls `isVisible()` on each target.

## Root cause

- **Confirmed:** Qt 6.12 stores raw `QQuickItem*` values in `Keys.forwardTo`. Destroying a target without removing it leaves a dangling pointer. A one-file repro that sets `forwardTo`, destroys the target, then presses Alt crashes in the same `keyPressed` frame.
- **Confirmed:** Horizon hot reload does `host.source = ""` and `host.setSource(...)` in the same turn. QML `destroy()` is deferred, so remount can run while the previous tree is still tearing down.
- **Confirmed with `followFocus()` logs:** on the remount, `follow()` sees the new keys listener as `Window.activeFocusItem`, but `item === listener` is false for that first wrapper. `isInside(item, stage)` is true because the listener is parented to `stage`, so `hear()` runs on the listener itself and assigns `listener.Keys.forwardTo = [listener]`. After that assignment the list length is 1 and reading `[0]` is a dangling `QmlListWrapper`. The next key, including Alt/`flagsChanged`, enters `QQuickKeysAttached::keyPressed` and dereferences that target.
- **Confirmed:** waiting one event-loop tick after teardown, or skipping `hear()` when the focused item is the keys listener, keeps `forwardTo` empty and Alt no longer crashes. The earlier `test_hotReloadReleasesActiveFocus` only remounted; it never sent a key, so this crash stayed hidden.
- **Related:** `docs/bugs/2026-12-30-horizon-qml-hot-reload-focus-crash.md` cleared focus before destroying items so the next mount would not read a destroyed `activeFocusItem`. That stopped the `QmlListWrapper::virtualGet` reload crash. It did not stop the listener from forwarding keys to itself after remount.

## Fix

- `svelte-qml/src/keys.js`: treat an item as the keys listener when `item === listener` or when it exposes the listener `keyDown` signal. `follow()` then does not call `hear()` on that item. `hear()` also returns without writing `Keys.forwardTo` on the listener.
- `svelte-qml/test/qml/tst_horizon_stage.qml`: add `test_hotReloadThenModifierKeyDoesNotCrash`, which focuses a tab, remounts in the same turn, then presses Alt.

## Verification

- Repro before the fix: focus `tab-v-main`, `host.source = ""`, remount immediately, `keyPress(Qt.Key_Alt)` → `SIGSEGV` in `QQuickKeysAttached::keyPressed`.
- After the fix: same sequence survives; listener `Keys.forwardTo.length` stays 0.
- `test_hotReloadReleasesActiveFocus` and `test_hotReloadThenModifierKeyDoesNotCrash` pass offscreen and on cocoa.
- `just horizon-check --stage --jobs 4`: 85 tests ran. The new reload-then-Alt case passed. After the serial retry, only the two known baseline failures remained: `test_deeplyNestedGroupsRenderInteractAndCleanUp` and `test_keyboardDeleteSkipsExitClone`.
- Web: `http://127.0.0.1:4175/examples/horizon/web.html` still mounted; Alt and navigator toggle worked. `just test-horizon-web` passed. `followFocus()` is QML-only.
- Live `flagsChanged` on a visible `just run` window was not driven. Agent-launched `qml` mounted in logs but never appeared in WindowServer, so Option could not be sent to that process. Cocoa `qmltestrunner` did send Alt after remount.

## Lesson

`Window.activeFocusItem === listener` is not a stable identity check across a QML remount. The keys listener lives under `stage`, so a failed identity check looks like an in-app focus target and `Keys.forwardTo` gets written onto the listener. After teardown/reload, send a real key in the regression test; remounting without a key does not exercise `QQuickKeysAttached::keyPressed`.
