# Proposal: bits-ui `bind:ref` parity

**Graph:** TRL-127  
**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md)  
**Ref:** [bits-ui ref](https://www.bits-ui.com/docs/ref)

## Problem

shadcn-svelte blocks use `bind:ref={triggerRef}` on `Dialog.Trigger` and similar. This repo uses internal `{@attach}` / `attachTrigger` only; no `$bindable ref`, no id-based delegation when child sets custom `id`.

## In scope

- `ref = $bindable(null)` on leaf parts that render an element (Trigger, Close, Content, …) — wave order: Dialog first.
- Setting `ref` from `{@attach}` on the renderer node (document type: not `HTMLElement` on QML).
- Custom `id` on parent part flows through spread so ref registry stays consistent.

## Out of scope

- Upstream `WithElementRef` type export (copy pattern in `src/bits/types.js` if needed).
- React-style callback refs.

## AC sketch

| ID | Check |
| -- | ----- |
| `test:ref-bind-mount` | Mount Trigger with `bind:ref`; node non-null after tick; cleared on unmount |
| `test:ref-custom-id` | Parent `id` + child spread; ref still resolves |

## Depends on

TRL-126 optional (mount timing). Can run in parallel if dialog files coordinated via peers.

## Spike?

**No dedicated spike.** ~1 focused impl + unit test; risk is QML/web node shape, not unknown algorithm.