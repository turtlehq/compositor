# Epic: bits-ui API parity (wave 2)

**Graph:** TRL-125 (epic) · file journal path `docs/issues/sqml-parity-bits-api-*`  
**Follows:** [sqml-parity-epic.md](sqml-parity-epic.md) slices 1–6 (playground parity PASS)

Headless **bits-ui v1** surface area not covered by the demo audit: [ref](https://www.bits-ui.com/docs/ref), [transitions](https://www.bits-ui.com/docs/transitions), [styling](https://www.bits-ui.com/docs/styling) (advanced), [dates](https://www.bits-ui.com/docs/dates).

## Sequence (recommended)

| Step | Wedge | Graph | Spike? | Status |
| ---- | ----- | ----- | ------ | ------ |
| 0 | **Mount + exit (transitions contract)** | TRL-126 | **Yes — start here** | **Closed** (Review PASS 2026-12-25) |
| 1 | `bind:ref` on compound parts | TRL-127 | Small impl after spike | **Closed** (Review PASS 2026-12-25) |
| 2 | Starting/ending style + `--bits-*` vars | TRL-128 | Partial overlap w/ 0 | **Closed** (Review PASS 2026-12-25) |
| 3 | Dates / Calendar family (phase 1 grid) | TRL-129 | No (component wave) | **Closed** (Review PASS 2026-12-25) |

## Rationale

- **Transitions (TRL-126)** unlocks shadcn dialog/popover motion without forking every Content part. Spike answers: timer `Presence` vs CSS `data-ending-style`, `forceMount` + `child({ open })`, whether Svelte `transition:` works on custom renderer web target.
- **Ref (TRL-127)** is isolated API work; floating already uses `{@attach}` internally.
- **Styling vars (TRL-128)** matter for porting blocks that size popovers to anchor width; can piggyback on exit-surface work in TRL-126.
- **Dates (TRL-129)** needs `@internationalized/date` + new bits; defer until overlay/ref patterns are stable.

## Follow-up (not in original 0–3 sequence)

| Wedge | Graph | Notes |
| ----- | ----- | ----- |
| Dates phase 2: DatePicker + keyboard | TRL-132 | **Closed** (Review PASS 2026-12-25) |
| **A11y: Layer 0 + Wave 1 Bits (QML Accessible)** | TRL-136 | **Closed** (Review PASS 2026-12-25) — [summary](sqml-parity-a11y/summary.md) |

## Ship gate (wave 2)

Same ladder as wave 1: `pnpm check`, `just test-qml-mounts` when touching bits/renderers, `pnpm test:e2e` for showcase paths. Spikes land `docs/plans/` or `docs/issues/TRL-126/` report; promote to impl issues only when spike AC met.