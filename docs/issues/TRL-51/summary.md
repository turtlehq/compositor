# TRL-51: Chrome/body focus, nested tab chords, navigator groups, shortcut catalog

**Parent:** TRL-2 · **Related:** [ADR-0003](../../adr/0003-keyboard-pane-navigation.md), [ADR-0020](../../adr/0020-pane-grouping-grammar.md), [ADR-0013](../../adr/0013-entity-projections-and-stage-contract.md)

## Goal

Pane **chrome** (tab strip) and **body** (content well) are separate activation bands. Keyboard chords resolve through one `resolveTabFocusContext()` so nested groups, pinning, new tabs, and fullscreen tiers behave predictably. Navigator mirrors the layout tree and distinguishes structural ungroup from workspace `hideTabBar`.

## Problem

- Whole-pane hover collapses chrome vs body; Super+, Alt+, Super+Space, and pin target the outer pane only.
- Navigator `buildNavTree` has nested data but presentation hides group innards; ungrouped vs hidden bar look identical.
- Pin unpin drops tabs onto focused pane tail, not the original grid slot.
- No closed-tab stack; chord table in settings lags product intent.
- Super+Space currently adds a tab; product wants command palette there.

## Decision (strategist)

| Topic | Call |
| --- | --- |
| Focus bands | `band: 'chrome' \| 'body'` per pane level; chrome = tab row hit targets; body = well + nested stage |
| Tab cycle | Super+,/. cycle tabs on pane implied by band + `nestedFocusByGroup` (same spine as `focusedFullscreenTarget`) |
| Tab move | Alt+,/. move along flattened tab order including into/out of groups (reuse drag insert ops) |
| Pin restore | Record `{ paneId, groupId?, tabIndex, layoutScope }` on pin; unpin inserts at recorded slot |
| Closed tabs | Per-workspace stack (viewId + restore hint); Alt+Shift+X and Super+Shift+T pop |
| Super+\\ | Toggle both sidebars: if both closed open both; if one open open the other; if both open close both (confirm in spec) |
| Super+Space | Command palette (new overlay; stub OK with “open settings” + noop list if palette UI is follow-on) |
| Fullscreen | Super+F = active **view**; Super+Shift+F = active **pane/group chrome** scope; existing Alt+Shift+F migrates per table |
| UI zoom | Super+Ctrl+Shift+F (user chord) whole-shell zoom; relate to TRL-3 pane content zoom only if shared mechanism |

## Shortcut table (macOS `mod` = Super/Cmd; Qt maps per ADR-0003)

| Action | Chord | Replaces / notes |
| --- | --- | --- |
| Next / prev tab | mod+, / mod+. | Nested drill |
| Move tab | alt+, / alt+. | Cross group boundaries |
| New tab (right of current) | mod+t | mod+Space → palette |
| Reopen closed tab | mod+shift+t, alt+shift+x | Shared stack |
| Close tab | alt+x | Was alt+x in settings only partially |
| Close pane/window/group | mod+w, alt+shift+ctrl+x | Scope from focus context |
| Pin / unpin tab | mod+p | Unpin restores slot |
| Pin overlay | mod+/ | Keep |
| Pane focus | mod+arrows | Keep |
| Group / ungroup | mod+g / mod+alt+g | Chrome scope |
| Toggle sidebars | mod+\\ | Replaces separate mod+[ ] as primary; keep [ ] as optional aliases in spec |
| Command palette | mod+Space | |
| Settings | mod+shift+, | |
| View fullscreen | mod+f | |
| Pane/group fullscreen | mod+shift+f | |
| Whole UI zoom | mod+ctrl+shift+f | |
| Workspace switch | mod+alt+←→ | Keep |

## Acceptance criteria (graph)

- [x] `node --test packages/svelte-qml/test/horizon-layout-ops-and-nav.test.mjs`
- [x] `node --test packages/svelte-qml/test/horizon-focus-context.test.mjs`
- [x] `just verify-static`
- [x] `node --test packages/svelte-qml/test/horizon-shell-chords.test.mjs`

**Reviewer / QA (not graph gates):**

- [ ] `bun run test:e2e:horizon -- --grep "focus band|reopen tab|command palette"` (`horizon-web.spec.ts`)
- [ ] Qt targeted chord smoke when `just horizon-fast` gains a hook

Settings `SHORTCUT_DEFAULTS` is covered by `horizon-shell-chords.test.mjs`.

## Slices (sequence)

1. Pure `resolveTabFocusContext` + tests; wire hover bands in Stage / GroupContent
2. Tab cycle/move/close/reopen + closed-tab stack
3. Pin restore metadata + unpin insert
4. Chord router expansion + settings list
5. Navigator tree labels, badges (`ungrouped`, `barHidden`), selection sync
6. Command palette shell (minimal)
7. Qt + web e2e / stage tests

## Links

[[issue:TRL-51]]
[[file:apps/compositor/src/App.svelte]]
[[file:apps/compositor/src/layout/nav-tree.js]]
[[file:apps/compositor/src/components/Stage.svelte]]