# Proposal: bits-ui advanced styling (vars + exit attrs)

**Graph:** TRL-128  
**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md)  
**Ref:** [bits-ui styling](https://www.bits-ui.com/docs/styling)

## Problem

shadcn blocks rely on:

- `data-starting-style` / `data-ending-style` for enter/exit
- `--bits-*` CSS variables (e.g. select/popover anchor width)

We support **Tailwind `class` + `data-*` state variants** on QML via `tw.js`; we do **not** set bits-managed attrs or variables.

## In scope

1. Set/remove `data-starting-style` on mount open (one frame or `requestAnimationFrame` / QML timer).
2. `data-ending-style` during close (likely shared with TRL-126).
3. Minimal var plumbing: write `--bits-*` to `node.cssVars` / inline style where shadcn expects width sync (start with one popover or select when those exist).

## Out of scope

- Full bits-ui var catalog
- Global CSS files without `class` (QML still needs IR/tw path)

## Depends on

TRL-126 spike for exit attr semantics.

## Spike?

**Partially merged into TRL-126** (ending style). Remaining var work is impl, not spike.