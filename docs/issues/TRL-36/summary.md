# TRL-36: Layer-2 UI epic (mirror)

**Parent:** — · **Plan:** [docs/plans/TRL-36-layer2-ui-prose-agent.md](../../plans/TRL-36-layer2-ui-prose-agent.md)

## Context

Extend `packages/svelte-qml` beyond shadcn `registry:ui` (56/56 done) into **layer 2**: agentic UI (shadcn [AI Elements](https://www.shadcn-svelte.com/docs/ai-elements)), settings widgets (UI Thing wishlist), and `<Prose editable />` for notes + chat.

ADR-0021: runtime kit stays in `@turtle/svelte-qml`; compositor and turtle-agent consume it. TRL-22 formula devtools continues in parallel.

## Child wedges

| ID | Title | Gate |
| --- | --- | --- |
| TRL-37 | Prose strategy + reference audit | **Start here** (queue → spec) |
| TRL-38 | AI primitives kit | After TRL-37 clarity on code/markdown overlap |
| TRL-39 | Settings widgets | Can parallel TRL-38 post-design |
| TRL-40 | Prose implementation | Blocked by TRL-37 |
| TRL-41 | Agent example on shared kit | Blocked by TRL-38 |

## Acceptance criteria

- [x] Plan indexed in `docs/plans/README.md`
- [x] Children TRL-37–41 with AC
- [ ] TRL-37 **Recommend** recorded (unblocks TRL-40)

## Links

[[issue:TRL-36]] · [[issue:TRL-37]] · [[file:packages/svelte-qml/docs/ui.md]] · [[file:packages/svelte-qml/docs/plans/product-direction.md]]