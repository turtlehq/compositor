# Qt requestAnimationFrame missed vsync and capped at 60 Hz

## Symptom

- Animations and the FPS sampler on Qt hovered around 60 fps on a 120 Hz ProMotion display.
- The same app in Chromium followed the display refresh rate, so the Qt surface felt less responsive than the web target.
- Each `requestAnimationFrame` call compiled a new QML `Timer` object, adding compounding overhead to per-frame animation loops.

## Root cause

**Confirmed:** `packages/svelte-qml/src/qt.js` implemented `requestAnimationFrame` as `timer(() => fn(Date.now()), 16, false, [])`. Every call created a `Timer` with `Qt.createQmlObject('import QtQuick\nTimer {}', ...)`, set a free-running 16 ms interval, and destroyed it after firing. That timer is not aligned to the render loop, so it tops out near 60 Hz, drifts against display vsync, and compiles a QML object inside every frame of an animation.

**Confirmed:** `Timer`-backed `setTimeout` and `setInterval` also compiled a fresh QML object per call, so short-lived timers added the same compilation tax.

## Fix

- `packages/svelte-qml/src/qt.js`:
  - Drive non-virtual `requestAnimationFrame` callbacks from one lazily created `FrameAnimation`, which Qt ticks on the render loop and throttles to the display refresh rate.
  - Start the clock only while callbacks are pending; keep it running when a callback schedules another frame, and stop it when the queue empties.
  - Run callbacks pending at frame start, skip ones cancelled during dispatch, and run newly scheduled callbacks on the next frame.
  - Pool QML `Timer` objects for `setTimeout` and `setInterval` instead of compiling one per call. `clearTimeout` and `clearInterval` return timers to the pool.
  - `clearAllTimers` frees pooled timers, stops frames, and drops the clock reference. `App.stop()` destroys every child of the parking item, so retaining pooled timers or the `FrameAnimation` across a reload left the next start using deleted QML objects.
  - `cancelAnimationFrame` is now its own export; it delegates to the virtual clock when present and otherwise removes only frame callbacks.
  - `setHolder` calls `clearAllTimers` when the holder changes.
- `packages/svelte-qml/test/qt-frame-clock.test.mjs`: unit coverage for clock reuse, next-frame scheduling, cancellation, thrown callbacks, timer pooling, and `clearAllTimers`.
- Web already uses native `requestAnimationFrame` and timers, so `platform-web.js` and the compositor web target need no matching change.

## Verification

- `node --test test/*.test.mjs` in `packages/svelte-qml`: 475 tests, 474 pass, 1 skipped, 0 fail.
- `just verify-static`: PASS.
- Real Qt harness loading `dist/horizon/Host.qml` on the built-in Retina ProMotion display: window `frameSwapped` 120/s, `FrameAnimation` 120/s, app `fps-value` `120 fps`, `frame-ms` `8.4 ms`, zero runtime errors.
- Same harness on a 60 Hz external display: 60 fps and 16.7 ms, matching that display's refresh rate.
- Repeated mount, stop, and remount on the same parking item: all three remounts found the pane, view, and tab with zero runtime errors, covering timer-pool and frame-clock teardown across host reload.
- `just horizon-check --stage` on a clean `HEAD` copy with the old versus new `qt.js`: both runs failed the same 30 pre-existing test names (dirty-tree unrelated work and existing motion/feature regressions). The change adds no new QML stage failures.
- `just test-compositor-web`: 39 passed, 1 failed (`window tab motion follows the reveal-underneath contract on the web target`, tied to unrelated in-progress `Stage.svelte` work). `qt.js` is Qt-only; the web target already uses native `requestAnimationFrame` and timers and is unaffected by this change.

## Lesson

A browser `requestAnimationFrame` polyfill built on `setInterval` or `Timer` is not equivalent on Qt. Use `FrameAnimation` so callbacks ride the same render loop as presentation, and pool QML objects created through `Qt.createQmlObject` when they are short-lived. Measure on the target display: a 60 Hz external monitor and a 120 Hz ProMotion panel give different ceilings.
