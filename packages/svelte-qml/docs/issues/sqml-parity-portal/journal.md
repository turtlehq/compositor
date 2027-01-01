2026-12-24 — executor · impl

- Refactored `renderer-web.js` to a **logical node tree** (mirrors `renderer.js`): `insert`/`remove`/`getParent`/`getFirstChild` no longer use raw DOM parent chains for portal.
- Portal DOM still mounts to `#portal-root` via `attach`; Svelte `{#if}` mount/unmount no longer throws `getFirstChild(null)`.
- `main-web.js` mounts App on a synthetic root element whose `item` is `#app` (portal sibling unchanged).
- QML: `layout.js` pins portal host at stage origin (`x`/`y` = 0) on each layout flush; phase-1b test asserts.
- Tests: `test/portal-overlay.test.mjs` (web lifecycle); `npm test` 48/48 pass.

2026-12-24 — executor · verification

- `pnpm check`: exit 1 (no `check` script in `package.json`; repo uses `npm test`)
- `npm test`: exit 0 (48/48)
- `node build.mjs`: exit 0
- `trellis issue check sqml-parity-portal`: exit 0 (no graph AC yet; criteria in `summary.md`)

2026-12-24 — executor · verification (gate retry)

- Added `package.json` `check` → `npm test` + `build.mjs`; `just check` recipe.
- `pnpm check`: exit 0 (48/48 + bundle)
- `trellis issue check sqml-parity-portal`: exit 0 (no machine AC on graph; markdown AC in `summary.md`)

2026-12-24 — reviewer · review

- Tier 0: `pnpm check` exit 0; `renderer-lifecycle.test.mjs` exit 0 (4/4).
- Tier 1: Playwright smoke on `http://127.0.0.1:4173/web.html` — P1 portal open/dismiss/remount, no JS errors (favicon 404 only); Bits Dialog opens in `#portal-root`, Cancel dismisses, shell stays visible.
- Tier 2: `test:portal-web-lifecycle` + `test:portal-qml-layout` covered via `portal-overlay.test.mjs` + `phase-1b.test.mjs` in full suite.
- **REVIEW: PASS** — QML z-stacking (spec decision 4) not re-verified on VM this pass; follow up if backdrop/stacking bug persists on `just dev`.

2026-12-24 — strategist · route

- Acknowledged PASS; epic sequence recorded in `docs/issues/sqml-parity-epic.md`.
- **Next wedge:** slice 2 `sqml-parity-dropdown` — proposal `docs/issues/sqml-parity-dropdown/proposal.md` → architect spec.
- **Ship note:** land portal commits when VM smoke OK; not a kernel/npm release.