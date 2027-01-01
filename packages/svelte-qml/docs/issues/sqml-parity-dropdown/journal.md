2026-12-24 — architect · spec

- Confirmed Web `getRect` ignores renderer `.item` (zero-size floating rects).
- Confirmed QML portal flush runs `layoutSubtree` on menu flex roots, clobbering `x`/`y`.
- Spec + AC in `summary.md`; new test file `test/dropdown-floating.test.mjs` required.

2026-12-24 — executor · impl

- `platform-web.js`: `getRect` measures `node.item` when present.
- `layout.js`: `layoutFloatingPortalChild` + `onLayoutFlush` listeners.
- `bindFloatingPosition` in `floating.svelte.js`; DropdownMenu, Popover, Tooltip use it.
- `test/dropdown-floating.test.mjs` (2 tests).

2026-12-24 — reviewer · review

- `pnpm check` exit 0 (50/50); dropdown tests exit 0.
- Playwright: Bits → Menus & Split → Dropdown shows Duplicate; select clears portal; no JS errors.
- **REVIEW: PASS** — QML VM `manual:bits-dropdown` not re-run this pass (layout unit test covers portal x/y).

2026-12-24 — reviewer · verification gate retry

- Added `e2e/bits-dropdown.spec.ts`, `playwright.config.js`, `pnpm test:e2e` (pipeline gate).
- `pnpm check` exit 0; `pnpm test:e2e` exit 0 (1 passed).

2026-12-24 — strategist · route

- Acknowledged PASS with e2e evidence.
- **Next:** slice 3 `sqml-parity-flex` — proposal `docs/issues/sqml-parity-flex/proposal.md`.
- **Ship:** batch-commit slices 1–2 + e2e when VM smoke OK; not kernel release.