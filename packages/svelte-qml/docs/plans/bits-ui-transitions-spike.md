# Spike plan: bits-ui transitions (TRL-126)

Timeboxed experiment. **Do not** refactor all bits in the spike; prove one dialog surface.

## Prerequisites

- Read [bits-ui transitions](https://www.bits-ui.com/docs/transitions) (`forceMount`, `child({ open })`, floating `wrapperProps` later).
- Peer tabs: avoid editing `src/bits/dialog/**` in parallel with spread/ref work on same files.

## Track A — CSS exit on QML (highest parity value)

**Hypothesis:** `data-ending-style` + existing `transition-opacity duration-150` in `tw.js` can defer unmount without Svelte transitions.

1. Extend `Presence` (or `ExitPresence.svelte.ts`) with phases: `open` → `closing` (set `data-ending-style`) → `unmounted` after `exitMs` **or** measured transition.
2. In spike branch only: `dialog/Portal.svelte` use `presence.mounted` instead of raw `{#if ctx.open}`.
3. On `Content` root `box`, toggle `data-state` / `data-ending-style` classes matching shadcn animate-out pattern (`opacity-0`, `scale-95` utilities if supported).
4. **Pass:** close dialog on QML; box stays visible fading ~150ms; `just test-qml-mounts` still green.

**Fail signal:** opacity snap-off with no fade → debug `applyClasses` + `data-ending-style` variant in `tw.js`.

## Track B — bits-ui `forceMount` API shape

1. Add optional `forceMount = false` on `dialog/Content.svelte`.
2. When `forceMount`, always render shell; expose `{#snippet child({ props, open })}` mirroring bits-ui (default snippet renders current `box` when `open`).
3. **Pass:** `examples/Bits.svelte` can opt into custom child without breaking default.

## Track C — Svelte `transition:fly` (web discriminator)

1. Under `forceMount`, wrap delegated element:

```svelte
{#if open}
  <div {...props} transition:fly={{ y: 8, duration: 150 }}>
```

2. Run `just web` + `pnpm test:e2e` (dialog path).
3. **Outcomes:**
   - **Works:** document as web-only enhancement; QML stays Track A.
   - **Broken:** file gotcha; CSS-only contract for dual target.

## Artifacts

| Deliverable | Where |
| ----------- | ----- |
| Spike report (which tracks passed) | `docs/issues/sqml-parity-bits-transitions/journal.md` |
| Decision | ADR candidate if mount contract is permanent |
| Throwaway code | Revert or promote to TRL-126 impl; no half-merged Presence in main without review |

## Not spikeable in the same box

| Item | Why |
| ---- | --- |
| **Dates (TRL-129)** | New deps + calendar grid + i18n; needs product slice |
| **Full `--bits-*` vars** | Many components; stub one var (`--bits-dialog-anchor-width`) only if dialog positions overlay |
| **bind:ref (TRL-127)** | Separate spike unnecessary; straight impl + mount test |

## Suggested commands

```bash
just test
just test-qml-mounts   # after dialog touches
pnpm test:e2e          # if Bits dialog path changes
```