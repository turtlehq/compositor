# Journal: sqml-parity-surface-copy

## 2026-12-25 — architect · spec

Synthesist HANDOFF from cohesion audit (dialog X line-break, body alignment, icon captions). Confirmed root cause: Web block-level `flex` vs QML block inline-flow; `text-*` alignment only on `<text>` nodes.

Spec adds `surface-layout.js`, compound defaults, ADR 0003, and `test/surface-layout-contract.test.mjs`. Epic slice 6; does not block slices 1–5 ship gate.

**Teach:** Dual-target parity fails when authors assume Tailwind and `tw.js` share a CSS box model. Surface copy belongs in named constants and ADR, not repeated in each demo snippet.

## 2026-12-25 — executor · impl

Landed `surface-layout.js`, contract test, wired Dialog/Description/toast defaults, Close `INLINE_ICON_BUTTON`, Bits popover+dialog and Primitives portal/captions. ADR 0003 Accepted.

## 2026-12-25 — strategist · route (post-review)

Reviewer PASS with `pnpm check`, `just test-qml-mounts`, e2e. Epic slice 6 closed. **Next:** optional 1-liner `toast/Description.svelte` → `SURFACE_BODY` (non-blocking); parallel FX/shadow/blur parity on active peer tab; human commit when parity hunks coalesce (avoid stomping peer paths).