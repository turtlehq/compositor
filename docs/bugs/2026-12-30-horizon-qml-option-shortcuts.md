# Horizon QML Option/Alt shortcuts did not fire on macOS

**Status:** fixed in the working tree, uncommitted as of 2026-12-30

## Symptom

On the Qt desktop target on macOS, **Option+X** (`Alt+X`, close tab) did nothing,
as did other Option-letter chords such as `Alt+P`, `Alt+Shift+P` and
`Alt+Shift+F`. The same shortcuts worked in Playwright web tests, and Option
punctuation (`Alt+,`, `Alt+.`, `Alt+/`) worked in QML.

## Root cause

- **Confirmed with a native Qt cocoa probe (Qt 6.12.1):** macOS Option changes
  `QKeyEvent::text()` to the composed character while `QKeyEvent::key()` stays
  the physical letter. Option+X arrives as key `88`, text `"≈"`, `AltModifier`;
  Option+P as `"π"`; Option+Shift+P as `"∏"`.
- `normalizeQtKey(code, text)` in `svelte-qml/src/events.js` preferred `text`
  whenever non-empty, so the synthetic `keydown` saw `ev.key === "≈"` instead
  of `"x"` and the app's `k === 'x' || k === 'X'` branch never matched. Punctuation
  happened to work because `QT_KEYS` maps key codes (`44`, `46`, `47`) before
  looking at text.
- **Why tests missed it:** QML/`QtTest` `keyClick(Qt.Key_X, Qt.AltModifier)`
  synthesizes plain text `"x"`, so the existing stage shortcut tests passed.
- **Confirmed on the web side too:** a real browser Option+X also reports
  `event.key === "≈"` with `code === "KeyX"`, but App's handler only read
  `ev.key`; Playwright's `Alt+x` sent `"x"`, so the web test also missed it.

## Fix

- `svelte-qml/src/events.js`: `normalizeQtKey(code, text, modifiers)` now uses
  the physical key code for letters and digits whenever a chord modifier
  (`Ctrl`/`Alt`/`Meta`) is held. `QT_KEYS` still maps named keys and punctuation
  first; plain typing and Shift behaviour keep using `text`.
- `svelte-qml/src/keys.js`, `svelte-qml/src/renderer.js`: pass modifiers into
  `normalizeQtKey`.
- `svelte-qml/examples/horizon/key-chords.js`: `shortcutKey(ev)` resolves DOM
  `code` (`KeyX`, `Comma`, `BracketLeft`, `Space`, arrows…) for shared App
  chords, falling back to `ev.key` for QML events (which already carry the
  resolved key). `examples/horizon/App.svelte` uses it in the window keydown
  handler.
- Tests:
  - `svelte-qml/test/events.test.mjs`: asserts the observed macOS tuples
    (`88/"≈"/Alt` → `x`, `80/"π"` → `p`, punctuation/arrows, plain typing).
  - `svelte-qml/test/horizon-key-chords.test.mjs`: covers physical code
    resolution and QML fallback.
  - `svelte-qml/e2e/horizon-web.spec.ts`: dispatches a synthetic macOS-style
    `KeyboardEvent` (`key: "≈"`, `code: "KeyX"`, `altKey: true`) and verifies
    the focused tab closes.

## Verification

- `node --test test/events.test.mjs test/horizon-key-chords.test.mjs`: pass.
- Native cocoa probe confirmed the key/text/modifier tuple; the normalize unit
  test reproduces it and the QML stage shortcut suite still passes.
- Playwright web target: new synthetic Option-chord test passes, existing
  shortcut and pin-dialog tests pass.

## Lesson

Do not model chords from `event.text` or `event.key` alone on macOS: Option
composes characters, and in Qt the letter is in the key code while in the DOM
it is in `event.code`. Prefer the physical key for chord matching, and add tests
with the platform's real composed text instead of only `QtTest` / Playwright
convenience key names that bypass the translation.
