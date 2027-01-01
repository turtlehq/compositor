# TRL-36: Layer-2 UI — AI elements, Prose, settings widgets

**Captured:** 2026-12-31 · **Epic:** TRL-36 · **Status:** Proposed scope (human + strategist)

## Problem

`svelte-qml` ships all 56 [shadcn-svelte `registry:ui`](https://www.shadcn-svelte.com/docs/components) primitives in `packages/svelte-qml/src/ui` (TRL-457, see [`ui.md`](../../packages/svelte-qml/docs/ui.md)). It does **not** ship:

- [Typography](https://www.shadcn-svelte.com/docs/components/typography) as components (upstream is class recipes only).
- [AI Elements](https://www.shadcn-svelte.com/docs/ai-elements) patterns (`Trace`, `CodeBlock`, `Message`, `MessageScroller`, `Bubble`, `Artifact`, …).
- Several high-value [UI Thing](https://uithing.com/components) patterns the team wants: multi-view carousel, circular progress, color picker, field choice-card, tag group, richer form features.

Agent chat today is a **local spike**: [`examples/agent/`](../../packages/svelte-qml/examples/agent/) (`Thought`, `Tools`, `Approval`, `PromptInput`) plus streaming [`Markdown`](../../packages/svelte-qml/src/markdown/). That is not a shared layer-2 kit.

Rich notes/editor intent exists in three places with different stacks:

| Reference | Path | Stack | Relevant surface |
| --- | --- | --- | --- |
| **prose-qml** | github.com/turtlehq/prose-qml | C++/QML `Prose.Transcript` | Streaming transcript, selection; **not Svelte** |
| **turtle-agent** | `turtleos/packages/turtle-agent` | Svelte 5 + DaisyUI-ish shell | `chat/*`, protocol parts, markdown render |
| **turtlenote** | `~/turtle/lab/apps/note/turtlenote` | Svelte + TipTap (`block-editor.svelte`) | Full block editor, mentions, `/` blocks, `editable` / `readonly` |
| **webcontainer-client** | `~/turtle/os/webcontainer-client` | Svelte + shadcn-svelte AI kit | `message-scroller`, `chat-transcript`, `thought-trace`, `chat-code-block` |

**Product direction** ([`product-direction.md`](../../packages/svelte-qml/docs/plans/product-direction.md)) still lists prose-qml as “keep C++, expose `<prose>`” and agent as TRL-458-class work. This epic **re-opens** that with an explicit **bridge vs rebuild** decision for `<Prose editable={bool} />`.

**SKU constraint (ADR-0021):** Layer-2 kits belong in `@turtle/svelte-qml` (`src/ui`, `src/markdown`, new `src/prose` or similar), not in `apps/compositor`. Horizon and turtle-agent consume the runtime; compositor-first sequencing (TRL-31–35, TRL-22 formula spike) continues in parallel.

## Goals

1. **One layer-2 catalog** in-tree: AI chat primitives + optional settings widgets, Qt + web parity.
2. **`<Prose />`** with `editable` (read vs edit) and a documented document model (likely Markdown or TipTap JSON; TBD in TRL-37).
3. **Agent client path**: `examples/agent` and future turtle-agent-on-svelte-qml use shared components, not forked markup.
4. **Traceable ports**: UI Thing / shadcn-svelte / webcontainer-client cited per component.

## Non-goals (this epic)

- Retiring Matter or the QML turtle-agent app in one jump.
- TipTap inside Qt V4 without a spike proving feasibility (TRL-37).
- npm publish of a separate `@turtle/svelte-qml-ui` package (TRL-35 remains optional).
- Typography page as components (may add `examples/typography` class recipes only).

## Wedge sequence (1-by-1)

```mermaid
flowchart TB
  E[TRL-36 epic]
  S[TRL-37 Spec spike: reference audit + Prose strategy]
  A[TRL-38 AI primitives kit]
  W[TRL-39 Settings widgets wishlist]
  P[TRL-40 Prose read/edit component]
  G[TRL-41 Agent example on shared kit]
  E --> S
  S --> A
  S --> P
  A --> G
  W --> G
  P --> G
```

| ID | Wedge | Outcome |
| --- | --- | --- |
| **TRL-37** | Reference audit + **Prose strategy** | Decision record: bridge prose-qml vs Svelte editor; document model; Qt/web split if any |
| **TRL-38** | AI primitives | `Trace`, `CodeBlock`, `Message`, `Bubble`, `MessageScroller` in `src/ui`; parity tests |
| **TRL-39** | Settings widgets | Color picker, circular progress, field choice-card, tag group; carousel multi-view if scoped |
| **TRL-40** | `<Prose editable />` | Implementation per TRL-37; read mode uses themed prose styles |
| **TRL-41** | Agent integration | Replace bespoke `examples/agent` pieces; alignment checklist vs turtle-agent protocol |

**Parallel work:** TRL-22 (formula devtools) stays on its lane; no blocking unless shared files conflict.

## UI Thing / shadcn adoption map

| Want | Target module | Primary port source |
| --- | --- | --- |
| Carousel several-per-view | `src/ui/carousel` | UI Thing Reka carousel semantics |
| Circular progress | `src/ui/circular-progress` | UI Thing |
| Color picker | `src/ui/color-picker` | UI Thing |
| Field choice-card | `src/ui/field` pattern doc + parts | UI Thing |
| Form features | `src/ui/form` | UI Thing / extend `createForm` |
| Tag group | `src/ui/tag-group` | UI Thing |
| AI Artifact | `src/ui/artifact` | shadcn-svelte AI Elements + UI Thing ai-elements |
| Typography | `examples/typography` or docs | shadcn class recipes + DESIGN tokens |

## Acceptance themes (epic)

- Plan linked from TRL-36 and `docs/plans/README.md`.
- TRL-37 records **Recommend:** with consequences for turtle-agent and turtlenote.
- Each impl wedge: `just test` + QML mount coverage for new `src/ui` families.
- ADR addendum or new ADR if Prose strategy changes ADR-0013 / product-direction prose row.

## Related graph

- TRL-17 (prose QML embedding spike, ADR-0013)
- TRL-16 (agent stage adapter)
- TRL-31 (SKU split)
- product-direction **Order** steps 4–6 (agent, prose)