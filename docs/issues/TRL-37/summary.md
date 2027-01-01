# TRL-37: Prose read/edit strategy and layer-2 reference audit

**Parent:** TRL-36 · **Plan:** [docs/plans/TRL-36-layer2-ui-prose-agent.md](../../plans/TRL-36-layer2-ui-prose-agent.md)

## Context

Trent wants a real `<Prose />` with a boolean **read/edit** prop (`editable` or `readonly`). Today:

- **Streaming read** for agent replies: `src/markdown` (`<Markdown text={…} />`), not a full document editor.
- **prose-qml**: C++/QML, good for Qt streaming transcript; not Svelte; product-direction still says "expose as `<prose>`".
- **Full edit** exists elsewhere on Svelte stacks only today.

This spike decides **bridge vs rebuild** and the **document model** before TRL-40 implementation.

## Reference matrix (audit inputs)

| Source | Location | Read | Edit | Mentions / blocks | Agent chat | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| svelte-qml Markdown | `packages/svelte-qml/src/markdown` | Yes (GFM subset) | No | No | Used in `examples/agent` | No syntax highlight in Qt yet; stream incremental |
| prose-qml | github.com/turtlehq/prose-qml | Yes | Yes (C++) | TBD in audit | QML agent transcript | License check before deps |
| turtlenote | `~/turtle/lab/apps/note/turtlenote` · `block-editor.svelte` | Yes | TipTap | `@` mentions, `/` blocks | No | `editable` + `readonly` props; graph save |
| turtle-agent | `turtleos/packages/turtle-agent` · `chat/*` | `renderMarkdown` | No in transcript | Entity cards | Full protocol parts | DaisyUI shell, not shadcn |
| webcontainer-client | `~/turtle/os/webcontainer-client` | Markdown in chat | Design canvas separate | — | shadcn **MessageScroller**, trace, code-block | Closest to target AI kit shape |

## Prose API sketch (draft for architect)

```svelte
<Prose
  value={doc}
  editable={mode === 'edit'}
  onchange={(next) => (doc = next)}
  placeholder="Write…"
/>
```

Open spec questions:

1. **Document type:** `string` (Markdown) vs JSON (TipTap doc) vs dual with adapters?
2. **Qt edit:** TipTap in V4 (unlikely without WebView) vs prose-qml bridge vs edit-web-only v1?
3. **Read styling:** shadcn typography classes as `Prose` variants vs extend `Markdown` internally?
4. **Selection / clipboard:** reuse text-selection work (sqml-text-selection) for read mode?

## Strategist momentum hypothesis (validate in spec)

1. Ship **TRL-38** AI kit from **webcontainer-client** + shadcn-svelte (unblocks TRL-41) without waiting for Prose edit.
2. **Read path:** formalize `Prose` read mode as themed prose container wrapping/enhancing `Markdown` (typography tokens from `DESIGN.md`).
3. **Edit path:** time-box spike — TipTap on **web** porting turtlenote extension subset; Qt edit via **prose-qml embed** OR read-only Qt until embed proves out (go/no-go doc section).

Architect owns final **Recommend:** and TRL-17 / product-direction alignment note.

## Acceptance criteria

- [ ] Reference matrix above completed with file-level pointers and risk rows
- [ ] **Recommend:** bridge vs rebuild vs hybrid with consequences
- [ ] Prose API contract (`editable`, `value`, events) in this file
- [ ] Note on [[issue:TRL-17]] and product-direction prose row

## Links

[[issue:TRL-37]] · [[issue:TRL-36]] · [[issue:TRL-17]]