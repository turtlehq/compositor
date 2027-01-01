# Epic: Split SKU and publish `@turtle/svelte-qml`

**Issue:** TRL-31 (epic) · **ADR:** [ADR-0021](../../adr/0021-sku-split-compositor-and-svelte-qml.md) · **Plan:** [svelte-qml-positioning-and-sku.md](../../plans/svelte-qml-positioning-and-sku.md)

## Goal

Separate **runtime** (`@turtle/svelte-qml`), **layout SDK** (`@turtle.tech/compositor`), and **reference host** (Horizon) so each has a clear semver and narrative boundary. Engineering stays compositor-first; public npm pitch stays layer-0 per [product-direction.md](../../../packages/svelte-qml/docs/plans/product-direction.md).

## Child issues

| ID | Phase | Title | Blocked by |
| --- | --- | --- | --- |
| TRL-32 | 1 | Decouple runtime from Horizon app | — |
| TRL-33 | 2 | External scaffold + app-author docs | TRL-32 |
| TRL-34 | 3 | Publish to npm | TRL-32 |
| TRL-35 | 4 | Optional `@turtle/svelte-qml-ui` split | — (backlog) |

ADR-0021 moves from **Proposed** to **Accepted** when TRL-32 acceptance criteria pass.

## Acceptance criteria (epic)

- [ ] Plan and ADR linked: `docs/plans/svelte-qml-positioning-and-sku.md` and `docs/adr/0021-sku-split-compositor-and-svelte-qml.md`
- [ ] Phased children TRL-32 through TRL-35 cover extraction, scaffold, publish, optional ui kit split

## Links

[[issue:TRL-31]] · [[issue:TRL-32]] · [[issue:TRL-33]] · [[issue:TRL-34]] · [[issue:TRL-35]]