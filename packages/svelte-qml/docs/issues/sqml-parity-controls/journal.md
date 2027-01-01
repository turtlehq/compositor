2026-12-24 — architect · spec

- Slider: custom component + track measure + stage `clientX` (not missing QML Slider type).
- FX hover scale largely unimplemented in `tw.js`; transitions gated on `twMounted`.
- Spec: `summary.md`; new `test/slider-controls.test.mjs`.

2026-12-24 — executor · impl

- `Slider.svelte`: `onLayoutFlush` remeasures track width; thumb `pointer-events-none` so drags hit the track.
- `test/slider-controls.test.mjs`: stage `clientX` math, transition toggle after `twMounted`, `hover:scale-105`.
- No `tw.js` changes: parsers already cover scale, transitions, border-l, ring.

2026-12-24 — reviewer · PASS

- Tiers 0–2 green; e2e regression 1/1.
- Slider fix matches spec (layout remeasure + thumb hit-test bypass). FX parsers covered by existing `tw-layout` border/ring tests + new transition/hover scale tests.
- `active:scale-95` not isolated in new tests; same `scale` path as hover; confirm on QML manual FX/Tasks buttons.
- Manual: `manual:bits-slider`, `manual:fx` still human on `just dev`.