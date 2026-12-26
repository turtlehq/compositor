# Journal: bits-ui styling (TRL-128)

## 2026-12-25 — architect · spec

- TRL-126 owns Dialog exit attrs; TRL-128 extends **Popover** Presence + `--bits-anchor-width` plumbing.
- Spec: `summary.md`; machine AC on graph TRL-128.
- Dropdown/Tooltip motion + full var catalog deferred.

## Teach

`--bits-*` vars are not global theme tokens: they are **per-surface** measurements synced from the anchor node. Write them on the floating content renderer node so both `resolveVar` (QML tw) and inline `style` (Web) see the same width.

## 2026-12-25 — executor · impl

- `sync-css-vars.js`, `anchor-css-vars.js`; Popover `Presence` + motion classes; `w-bits-anchor` + `resolveVar` in `tw.js`.
- `test/bits-styling-contract.test.mjs` added.