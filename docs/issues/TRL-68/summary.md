# TRL-68 — Horizon view projections v0 (prose, terminal, browser)

**Parent:** TRL-36 · **Related:** [ADR-0013](../../adr/0013-entity-projections-and-stage-contract.md), [ADR-0019](../../adr/0019-app-contributions-versioning-conformance.md), [ADR-0021](../../adr/0021-sku-split-compositor-and-svelte-qml.md), TRL-37 (prose strategy) · TRL-40 (full `<Prose />` later)

## Problem

Pane tabs already carry `viewUris` and `entity.open` binds URIs into `ViewCard`, but the well still renders **harness chrome** (dimensions, mount counter) instead of a **view projection** chosen from the URI. Agent, location bar, and desk recipes need real surfaces for files, shells, and web content without forking per-app markup.

## Goal

Introduce a **host-owned view projection registry** in the compositor that maps `viewUris[viewId]` → a small set of renderers inside the pane well (Qt + web parity where v0 allows). Keep **native embed spikes** (Ghostty, prose-qml, WebEngine) behind ADR-0019 bridges; v0 uses **Svelte wells** + fixtures.

## In scope (v0)

| Projection | URI signals (first match wins) | Renderer (v0) | Qt | Web |
| --- | --- | --- | --- | --- |
| **prose** | `file://` ending in `.md` / `.markdown`; optional `meta.viewKind=prose` on `entity.open` | `@turtle/svelte-qml` `Markdown` over fetched/static body; scroll inside well | Same (load via `#platform` read or bundled fixture map) | `fetch` allowed paths only |
| **terminal** | `command://…`, `terminal://…`, tab `icon: terminal` without URI → default `terminal://local` | Monospace scroll region + fixture transcript lines; `objectName=view-terminal` | Same | Same |
| **browser** | `https://` host allowlist (fixtures: `https://trellis.computer`, `https://example.com`) | `<iframe>` in well; `objectName=view-browser` | Placeholder text panel `view-browser-qt-stub` (WebEngine follow-on) | iframe |

**Harness fallback:** unmatched URI keeps current `ViewCard` size label (no regression).

## Out of scope (v0)

- Full **TRL-40** `<Prose editable />` or prose-qml `registerElement` embed
- Ghostty / real PTY
- Arbitrary navigation, downloads, or non-allowlisted https origins
- New entity schemes in `ENTITY_SCHEMES` (reuse `file`, extend open payload `meta` only)
- Lens **sidebar** projections (stage well only)

## Architecture

```
viewUris[viewId]
       ↓
resolveViewProjection(uri, { icon, meta })  →  { kind, source, allowlist? }
       ↓
ViewProjectionHost.svelte (replaces harness body in ViewCard when kind ≠ harness)
       ↓
ViewProse | ViewTerminal | ViewBrowser | (harness)
```

| Module | Responsibility |
| --- | --- |
| `apps/compositor/src/model/view-projection.js` | Pure resolver + allowlist constants; unit-tested |
| `apps/compositor/src/components/view/ViewProjectionHost.svelte` | Dispatch + well chrome (`--hl-well-*`, inset per pane contract) |
| `apps/compositor/src/components/view/ViewProse.svelte` | Markdown read |
| `apps/compositor/src/components/view/ViewTerminal.svelte` | Fixture transcript |
| `apps/compositor/src/components/view/ViewBrowser.svelte` | iframe (web) / stub (Qt) |
| `ViewCard.svelte` | Host frame; passes `uri`, `title`, `viewId`; hides dimension overlay when projection active |

**Content loading (prose):**

- Web: `GET` against dev server paths for known fixtures (`DESIGN.md`, `packages/svelte-qml/docs/horizon.md`) mapped from `file://` URIs in resolver fixtures.
- Qt: `readTextFile` or preloaded map keyed by URI (no network).

**Desk recipes:** optional `uri` on coding preset Terminal tab: `terminal://workspace`.

**Agent / commands:** unchanged `entity.open`; projections derived from URI only.

## Acceptance criteria (graph)

- [ ] `pnpm check`
- [ ] `just verify-static`

## Acceptance criteria (impl — register on issue at executor start)

- [ ] `node --test apps/compositor/test/view-projection.test.mjs` (resolver matrix: file.md → prose, command → terminal, https allowlist → browser, unknown → harness)
- [ ] Playwright: `e2e/horizon-web.spec.ts` — add `view projection` describe with:
  - open `file://DESIGN.md` (or fixture) → `view-prose` visible, markdown heading text present
  - open `terminal://demo` → `view-terminal` contains fixture line
  - open allowlisted `https://example.com` → `view-browser` iframe (web target; skip assertion on Qt in same spec file using existing web-only harness)
- [ ] Qt: extend `tst_horizon_stage.qml` or horizon-check stage — one smoke opening URI-backed tab shows `view-prose` or `view-terminal` objectName (no iframe on Qt)

## Files (expected)

- `apps/compositor/src/model/view-projection.js`
- `apps/compositor/test/view-projection.test.mjs`
- `apps/compositor/src/components/view/*.svelte`
- `apps/compositor/src/components/ViewCard.svelte`
- `packages/svelte-qml/e2e/horizon-web.spec.ts` (new tests)
- `packages/svelte-qml/docs/horizon.md` (view projection section)
- Optional: `docs/adr/` addendum only if URI allowlist becomes durable policy

## Test plan (executor)

1. Unit resolver table (all rows in spec).
2. Manual: `entity.open` from agent `/open file://packages/svelte-qml/docs/horizon.md`.
3. `just visual-shot view-projections` after UI lands.

[[issue:TRL-68]] [[issue:TRL-36]]