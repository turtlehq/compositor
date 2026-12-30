2026-12-24 — architect · spec

- Root cause: App shell scroll prevents flex-1 tab bodies from taking stage remainder on QML.
- Spec + fixture tests in `summary.md`; App.svelte wrapper is explicit contract change.

2026-12-24 — executor · impl

- `App.svelte`: bounded shell (`min-h-0`), tab wrapper `flex-1 min-h-0`; P1 scroll wrapper.
- `Tasks.svelte` / `Bits.svelte`: `min-h-0` on flex chains.
- `Splitter.svelte`: `onLayoutFlush` remeasure for group dimensions.
- `test/flex-parity-fixtures.test.mjs` (2 tests).

2026-12-24 — reviewer · review

- `pnpm check` exit 0 (52/52); `pnpm test:e2e` exit 0 (1).
- Playwright: Tasks tab composer input in lower half of viewport.
- **REVIEW: PASS** — QML VM manual not re-run; fixture tests + shell change match spec.

2026-12-24 — strategist · route

- PASS acknowledged; **next:** slice 4 `sqml-parity-controls`.
- Recommend batch commit slices 1–3 + e2e when human confirms VM/web.