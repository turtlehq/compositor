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