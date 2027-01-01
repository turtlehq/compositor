# TRL-53 — Spec: Slice 2 (flattened tab move, palette v2, Qt chord)

**Parent:** TRL-51 (closed) · **Proposal:** TRL-53 · **Related:** [ADR-0013](../../adr/0013-entity-projections-and-stage-contract.md), [ADR-0019](../../adr/0019-app-contributions-versioning-conformance.md)

## Goal

Complete TRL-51 slice 2: **Alt+, / Alt+.** moves the active tab along a **workspace-flattened tab order** (across pane edges and into/out of nested group innards), drive the command palette from **contributions + descriptors** (no hardcoded allowlist in `CommandPalette.svelte`), and add a **Qt stage chord smoke** plus web e2e coverage for palette + reopen.

## Non-goals

- Full command palette UX polish (icons, recents, entity search): follow-on.
- Replacing `Alt+Shift+X` web e2e for reopen (Chromium steals `Mod+Shift+T`); add **Qt** `Mod+Shift+T` smoke only.

## 1. Flattened tab order

Pure module `apps/compositor/src/layout/flattened-tab-order.js`:

- `buildFlattenedTabSlots(config, groupLayouts)` → ordered `{ scope: 'workspace'|'group', groupId, paneId, tabId }[]`.
- Walk outer `config.root` panes in **LTR then TTB** (`x`, then `y`), same order `Stage` uses for `orderedPanesForContext` at workspace scope.
- For each pane tab: leaf tab → one slot; group tab → recurse into `groupLayouts[tabId]` with the same pane ordering inside the group host.
- `moveTabInFlattenedOrder(config, groupLayouts, ctx, delta)` → new configs (immutable) applying one step along the list (remove from source pane, insert at destination index; update `activeTabIndex` / focus targets).

Wire `Stage.svelte` / `GroupContent.svelte` `moveFocusedTab`: when intra-pane swap is impossible, call pure mover instead of only `moveTabAcrossAdjacentPane` (adjacent **pane** only).

```mermaid
flowchart LR
  chords[Alt+, /.] --> ctx[resolveTabFocusContext]
  ctx --> intra{next index in pane?}
  intra -->|yes| swap[swap tabs in pane]
  intra -->|no| flat[moveTabInFlattenedOrder]
  flat --> ops[layout-ops cloneConfig]
```

## 2. Contributions-backed command palette

- Add menu region **`command.palette`** (ADR-0019). Contributors register preset rows (`command`, `args`, `title`, `when`, `priority`).
- Compositor: `registerCommandPaletteContributions(menuRegistry)` beside existing menu modules; seed workspace/sidebar/lens presets currently hardcoded in `PRESET_ITEMS`.
- Extend `STAGE_COMMAND_DESCRIPTORS` entries with optional **`palette: true`** (default false). `CommandPalette.svelte` builds rows from:
  1. `stageBus.listCommands().filter(palette)`
  2. `menuRegistry.resolve('command.palette', ctx)`
  3. Fixed chrome rows: `stage.undo` (when audit tail), `settings.open`
- Remove `RUNNABLE_IDS` allowlist; ratchet: `verify-static` or unit test asserts no `RUNNABLE_IDS` substring in `CommandPalette.svelte`.

## 3. Verification

| Surface | What |
| --- | --- |
| Unit | `horizon-flattened-tab-move.test.mjs` — fixture desk with group tab; move across outer→inner boundary |
| Unit | `horizon-command-palette-contributions.test.mjs` — registry resolve + descriptor `palette` flag |
| Web e2e | Existing grep cases + **new**: palette lists a contributed preset (`objectName` `command-palette-item-sidebar-both` or contributor id) |
| Qt | Named stage test `nestedAltTabMoveFlattened` in `tst_horizon_stage.qml`: grouped desk, Alt+. moves active tab into nested pane strip (assert tab id on inner `group-tabs-*`) |
| Static | `pnpm check`, `just verify-static` |

## Acceptance criteria (graph)

- [ ] `node --test packages/svelte-qml/test/horizon-flattened-tab-move.test.mjs`
- [ ] `node --test packages/svelte-qml/test/horizon-command-palette-contributions.test.mjs`
- [ ] `pnpm check`
- [ ] `just verify-static`
- [ ] `pnpm exec playwright test --config=playwright.horizon.config.js e2e/horizon-web.spec.ts --grep "command palette"`
- [ ] `cd packages/svelte-qml && node scripts/horizon-check.mjs --js --stage nestedAltTabMoveFlattened`

## Files (primary)

| Area | Path |
| --- | --- |
| Pure order | `apps/compositor/src/layout/flattened-tab-order.js` |
| Wire | `apps/compositor/src/components/Stage.svelte`, `GroupContent.svelte` |
| Contributions | `apps/compositor/src/contributions/command-palette-menu.js`, `packages/svelte-qml/src/contributions.js` (region doc only if needed) |
| Palette UI | `apps/compositor/src/components/CommandPalette.svelte` |
| Descriptors | `apps/compositor/src/commands/stage-commands.js` |
| Tests | `packages/svelte-qml/test/horizon-flattened-tab-move.test.mjs`, `horizon-command-palette-contributions.test.mjs`, `test/qml/tst_horizon_stage.qml`, `e2e/horizon-web.spec.ts` |

## Qt + web parity

Same flattened mover and palette resolve on both targets; no QML-only chord table forks.

[[issue:TRL-53]]