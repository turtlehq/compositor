# Spec: bits-ui `bind:ref` parity (slice TRL-127)

**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md) · graph **TRL-125**  
**Proposal:** [proposal.md](proposal.md)  
**Depends on:** TRL-126 closed (Dialog mount motion); spread contract ([ADR-0002](../../../adr/0002-spread-attribute-integrity.md))

## Problem

shadcn-svelte / bits-ui blocks use `bind:ref={triggerRef}` on compound parts so parents can measure anchors or wire focus. This repo exposes `{@attach}` helpers (`attachTrigger`, focus/dismiss) but no `$bindable ref`, and ref is not composed with those attaches when consumers use the `child` snippet.

**Ref type:** the **renderer element node** (`{ type, item, attributes, … }`), not raw `HTMLElement` / `QQuickItem`. Callers that need DOM/Qt geometry use `node.item` (same as `#platform` `getRect`).

## Decisions

1. **`src/bits/bind-ref.js`** — shared attach chaining:
   - `setRef(ref, node)` / `clearRef(ref, node)` — assign `$bindable` ref; clear only when still pointing at `node`.
   - `bindRefAttach(ref)` — returns `{@attach}` callback that sets/clears ref on mount/unmount.
   - `composeAttach(...attachFns)` — runs multiple attach factories on one node; forwards cleanup.
2. **Wave 1 parts (Dialog only):** `Trigger`, `Close`, `Content` (default `box` path). Each accepts `ref = $bindable(null)`.
3. **Snippet API:** When `child` is used, pass **`attachRef`** (from `bindRefAttach(ref)`) alongside existing `attach` / `attachTrigger` / `attachLayer` so consumers can `{@attach composeAttach(attachTrigger, attachRef, userAttach)}`.
4. **`id`:** If `id` is set on the part props or merged spread, it must reach the mounted element (`setAttribute` / spread); `ref` still targets that same node after bind.
5. **No `if (isQml)`** in bits; dual target via renderer only.

## Out of scope (this slice)

- Popover / Dropdown / Tooltip / Toast ref (follow-up impl issue or wave 2)
- Exported `WithElementRef` generic (optional `src/bits/types.js` comment only)
- Callback refs

## Acceptance criteria

| ID | Criterion |
| ---- | ----------- |
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:ref-bind-mount` | `node --test test/bits-ref-bind.test.mjs` — `bindRefAttach` sets ref on attach, clears on detach; Dialog `Trigger`/`Close`/`Content` sources export `ref = $bindable` and compose ref with existing attach |
| `test:ref-custom-id` | Same file — `mergeProps` with `id` on trigger spread; contract test that id key reaches spread builder output |
| `test:qml-mounts` | `just test-qml-mounts` — 24/24 |
| `test:e2e-regression` | `pnpm test:e2e` — `e2e/bits-dropdown.spec.ts` |

## Implementation notes (Executor)

| Area | Files |
| ---- | ----- |
| Helper | **New** `src/bits/bind-ref.js` |
| Dialog parts | `src/bits/dialog/Trigger.svelte`, `Close.svelte`, `Content.svelte` |
| Tests | **New** `test/bits-ref-bind.test.mjs` |
| Docs | Append hop to `journal.md` |

**Trigger sketch:**

```svelte
let { ref = $bindable(null), child = undefined } = $props()
const attachRef = bindRefAttach(ref)
// default: compose attachTrigger + attachRef on delegated element
// child: child({ props, attachTrigger, attachRef })
```

**Content sketch:** `composeAttach(attachLayer, bindRefAttach(ref))` on default `box`.

Restore **`attachTrigger`** on `Dialog.Trigger` snippet args if missing (parity with dropdown/popover); dialog anchor is optional but snippet contract must stay consistent.

## Verification ladder

`pnpm check` → `node --test test/bits-ref-bind.test.mjs` → `just test-qml-mounts` → `pnpm test:e2e`.