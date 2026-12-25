2026-12-24 — architect · spec

- Root cause: `StopAtBounds` + wheel clamp in `bindFlickableWheel`.
- MVP: `scroll-physics.js` + `DragAndOvershootBounds` + snap-back on wheel overshoot; no Matter C++.
- Spec: `summary.md`; tests `scroll-rubber-band.test.mjs`.

2026-12-24 — executor · impl

- `src/scroll-physics.js`: rubber-band math, `bindFlickableWheel`, idle snap via `NumberAnimation`.
- `tw.js` / `renderer.js`: `DragAndOvershootBounds` on Flickables.
- `test/scroll-rubber-band.test.mjs`: pure physics + snap mock.

2026-12-24 — reviewer · PASS

- `StopAtBounds` removed; wheel uses rubber-band + 120ms idle snap.
- WheelHandler→`_sqOnWheel` path not unit-tested (Qt global isolation); covered by delta + snap mocks.
- Manual P1/Tasks scroll feel on `just dev` remains human.
2026-12-24 — follow-up · library physics, own scrollbars, overflow modes

- Replaced the rubber-band MVP with a port of the library UI's `ElasticScroll.qml`
  (`config/omarchy/plugins/.shared/ElasticScroll.qml`): same velocity sampling,
  friction coast, asymptotic edge stretch, critically damped edge spring, wheel
  glide and rebound curve, read from the same `~/.local/state/turtle-scroll.json`
  with the library's keys and clamps. `src/scroll-physics.js` is the pure core
  (two axes, plus browser-style gesture latching for nested scrollers);
  `src/scroll-view.js` is the QML shell (Flickable, WheelHandler on the
  Flickable itself so nested views see the wheel first, FrameAnimation for
  vsync frames, preference polling).
- Scrollbars: overlay thumbs drawn in QML, 6px, zinc-700 → zinc-500 hover →
  zinc-400 drag; they show while their view scrolls or is hovered, then fade, so
  nested views' bars don't stack on a shared edge. Thumb drag scrubs; track
  press pages. Web: native scrollbars styled to match (`renderer-web.js`).
- Overflow: `overflow-auto` bars while overflowing, `overflow-scroll` always,
  `overflow-x-*`/`overflow-y-*` per axis, `overflow-*-hidden/clip` clip only,
  `scrollbar-none` hides bars. Mouse-drag flicking is off (`interactive: false`),
  as on the web, so drags inside reach sliders and text.
- Verified: `node --test` 73/73; understudy trackpad + wheel scene on the VM's
  qml6 (P1 inner scroll, page); `--scroll-trace` shows the user's speed 4 applied,
  edge pull levelling off under the viewport, and a 17-frame (~273 ms) rebound
  against the library's 280 ms.
- Found: on Wayland, Qt 6.12 gives mouse-wheel notches a pixelDelta (15) with
  no scroll phase, so the library's `wheelStep` glide branch never runs; notches
  take the phase-less touchpad path (instant step, then a momentum coast). The
  library has the same behaviour; left matching it, pending a decision.
- Open: web layout keeps a 12px native gutter that the QML overlay bars don't
  take; web physics are still the browser's.
