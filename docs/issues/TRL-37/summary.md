# TRL-37: Prose read/edit strategy and layer-2 reference audit

**Parent:** TRL-36 · **Plan:** [docs/plans/TRL-36-layer2-ui-prose-agent.md](../../plans/TRL-36-layer2-ui-prose-agent.md) · **Blocks:** TRL-40

## Recommend (accepted for TRL-40)

**Hybrid extraction, not a greenfield Svelte editor.** Align with [architecture-roadmap.md §2.1](../../../packages/svelte-qml/docs/plans/architecture-roadmap.md):

| Backend | Edit | Read-only (`editable={false}`) |
| --- | --- | --- |
| **Qt / QML** | `registerElement('prose')` → **prose-qml** (`ProseEditor` or read-only view) | Same host, editing disabled |
| **Web** | Extract **prose-web** from turtlenote (`block-editor.svelte`, TipTap 3) | TipTap `editable: false` or fall back to `<Markdown>` for GFM-only surfaces |

**Do not** port TipTap into Qt V4 for v1. Agent reply streaming stays on **`Markdown`** until Prose read path subsumes simple GFM.

**Two presets** (one component, `mode` prop):

- `mode="composer"` — `ProseComposer` (comment/title ergonomics from turtlenote).
- `mode="document"` — `ProseDocument` (blocks, slash, mentions).

**Parallel work:** **TRL-38** AI primitives proceed independently; `CodeBlock` for tools ≠ Prose document code blocks.

## Reference matrix

| Source | Path | Read | Edit | Doc model | Agent / notes |
| --- | --- | --- | --- | --- | --- |
| svelte-qml `Markdown` | `packages/svelte-qml/src/markdown` | GFM stream | — | Markdown string | `examples/agent`; incremental parse |
| prose-qml | `turtleos/packages/prose-qml` | Native blocks | C++ blocks | Lossless MD round-trip | `registry.js` stub; TRL-17 spike |
| turtlenote | `~/turtle/lab/apps/note/turtlenote` · `block-editor.svelte` | Yes | TipTap 3 | PM JSON + GFM via `@tiptap/markdown` | `PageServices` seam |
| turtle-agent | `turtleos/packages/turtle-agent` · `chat/*` | `renderMarkdown` | — | UIMessage parts | Port **behavior** to TRL-41, not DaisyUI markup |
| webcontainer-client | `~/turtle/os/webcontainer-client` · `ui/message-scroller`, `chat-*` | MD in transcript | — | AI SDK messages | **Primary port target** for TRL-38 |

### Risks

| Risk | Mitigation |
| --- | --- |
| prose-qml license | Audit before npm; keep optional native dep |
| TipTap bundle size on web | Tree-shake presets; composer ≠ full document |
| Qt/web feature skew | Document in `ui.md`; AC tests both backends per mode |
| Duplicate markdown stacks | Agent uses `Markdown` until Prose read covers needed GFM |

## Prose public API (TRL-40 contract)

```svelte
<script>
  import { Prose } from '@turtle/svelte-qml/prose' // path TBD: src/prose or registerElement wrapper

  let doc = $state(markdownOrJson)
  let mode = $state('document') // 'document' | 'composer'
</script>

<Prose
  {mode}
  editable={isEditing}
  value={doc}
  onchange={(next) => (doc = next)}
  services={pageServices}
  placeholder="Write…"
  class="prose-muted"
/>
```

| Prop | Type | Notes |
| --- | --- | --- |
| `editable` | `boolean` | `false` → no handles, slash, or mutation; selection/copy OK |
| `mode` | `'document' \| 'composer'` | Maps to architecture-roadmap presets |
| `value` | `string \| object` | Markdown string and/or TipTap JSON per backend capability |
| `onchange` | `(next) => void` | Fired on commit boundaries (debounced save in apps) |
| `services` | `PageServices` | `{ search, find, href, navigate }` for `@` / links |

Read-only styling: **`DESIGN.md` / `--hl-*` tokens**, not a separate Typography component package.

## TRL-38 / TRL-41 alignment

- **TRL-38:** Port `Trace`, `CodeBlock`, `Message`, `Bubble`, `MessageScroller` from shadcn-svelte / webcontainer-client into `src/ui`.
- **TRL-41:** Replace `examples/agent` bespoke pieces; keep turtle-agent **protocol** (parts, transports).

## Related issues

| ID | Relationship |
| --- | --- |
| **TRL-17** | prose-qml embed spike after stage seams; **still valid** for native QML integration testing |
| **TRL-460** (product-direction label) | Superseded by TRL-36/40 sequencing for prose; see below |
| **TRL-36** | Parent epic |

## Product-direction alignment

Row *prose-qml* in [product-direction.md](../../../packages/svelte-qml/docs/plans/product-direction.md) remains directionally correct (**QML native + web twin**). TRL-37 narrows implementation: **Svelte façade `<Prose editable />`** over `registerElement`, extraction from turtlenote on web, not a rewrite of prose-qml in JS on Qt.

## Acceptance criteria

- [x] Reference matrix + **Recommend** (this file)
- [x] Prose API sketch (`editable`, `mode`, `value`, `services`)
- [x] TRL-17 + product-direction supersede note (above)

## Links

[[issue:TRL-37]] · [[issue:TRL-36]] · [[issue:TRL-17]] · [[file:packages/svelte-qml/docs/plans/architecture-roadmap.md]]