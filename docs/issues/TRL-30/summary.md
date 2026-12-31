# TRL-30: Fix Horizon QML crash on modifier key after hot reload

**Parent:** TRL-2 · **Bug:** [Horizon QML hot reload crashes on the next modifier key](../../bugs/2026-12-30-horizon-qml-reload-alt-forwardto-crash.md)

## Goal

Land the uncommitted `keys.js` fix so a Horizon QML remount followed by Alt or another modifier does not crash in `QQuickKeysAttached`.

## Context

After hot reload, `followFocus()` can see the keys listener as `Window.activeFocusItem` under a wrapper that is not `=== listener`. The listener is parented to `stage`, so a failed identity check treated it as an in-app focus target and wrote `Keys.forwardTo` onto the listener itself. The next key then crashed.

This slice stays separate from ADR-0020 grouping (TRL-29). `.vscode/settings.json` stays out.

## Acceptance criteria

- [ ] `keys.js` does not write `Keys.forwardTo` onto the listener
- [ ] QML reload-then-Alt test passes (`cd svelte-qml && just horizon-fast test_hotReloadThenModifierKeyDoesNotCrash`)
- [ ] Bug report `docs/bugs/2026-12-30-horizon-qml-reload-alt-forwardto-crash.md` exists

## Links

[[issue:TRL-30]]
[[file:svelte-qml/src/keys.js]]
