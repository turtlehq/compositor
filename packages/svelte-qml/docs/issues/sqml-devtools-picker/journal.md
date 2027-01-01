# Journal: devtools picker (TRL-134)

## 2026-12-25 — architect · spec

- Stage 1 slices 1–3 in one spec; no `src/` touches.
- Contract: `summary.md`; graph AC on TRL-134.

## Teach

Selection state lives in the **hub**, not the poll loop, so MCP `selected` works even when the app's long poll is held.

## 2026-12-25 — executor · impl

- Slices 1–3: `pick.js`, hub `selection` / `open`, MCP `selected`, devtools shell + Host args.
- Tests: `devtools-picker.test.mjs`, `devtools-bundle-unchanged.test.mjs`.
- Reviewer: manual real-window pick (offscreen insufficient).
- Gate fix: `tst_bits_tabs.qml` DatePicker test clicks trigger `parent` so QtTest hits the button MouseArea (not label text only).

## 2026-12-25 — reviewer · review

- **REVIEW: PASS on TRL-134** (devtools wedge). `just test-qml-mounts` exit 0; `pnpm test:e2e` exit 0 (2 tests); picker + bundle-unchanged tests green. Desk `pnpm check` exit 1 from peer keys/web-server (not picker scope).

## 2026-12-25 — strategist · route

- **Pathway A:** close after human commits devtools-only paths. **Hold stage 2** until proposal week-of-use check passes.
- **Parallel:** TRL-125 bits-api and TRL-136 a11y stay with active peer tabs; do not mix picker commit with their hunks.