# Journal: bits-ui bind:ref (TRL-127)

## 2026-12-25 — architect · spec

- Parent proposal: `proposal.md`; epic step 1 after TRL-126 spike closed.
- Contract: `src/bits/bind-ref.js` + Dialog `Trigger` / `Close` / `Content` wave 1.
- Machine AC in `summary.md`; graph TRL-127 updated with `test:*` commands.
- Mermaid omitted (attach chain is local; no cross-service flow).

## Teach

`bind:ref` in bits-ui is not a separate DOM lookup: it is the same renderer node `{@attach}` already sees, exposed outward for measurement and focus helpers. Compose ref attach **before or after** anchor attach, but always clear on unmount to avoid stale pointers.

## 2026-12-25 — executor · impl

- `src/bits/bind-ref.js` — `bindRefAttach`, `composeAttach`, `setRef` / `clearRef`.
- Dialog `Trigger` / `Close` / `Content`: `ref = $bindable(null)`, `id` on spreads; snippet `attachRef` + composed `attach`.
- `Root.svelte`: `setTriggerAnchor` / `clearTriggerAnchor` for trigger attach parity.
- `test/bits-ref-bind.test.mjs` added.