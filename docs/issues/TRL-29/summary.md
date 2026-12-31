# TRL-29: Land pane grouping grammar (ADR-0020)

**Parent:** TRL-2 · **ADR:** [ADR-0020](../../adr/0020-pane-grouping-grammar.md) · **Visual:** [adr-0020-pane-grouping-grammar_aid.html](../../artifacts/adr-0020-pane-grouping-grammar_aid.html)

## Goal

Land the uncommitted pane-grouping batch. Grouped panes stay the default and keep a tab bar. Ungrouped panes hide the tab bar. Super+G and Super+Alt+G share the same commands on Horizon Qt, Horizon web, and the legacy host.

## Context

The working tree already contains `TabGroupConfig.grouped`, core helpers in `src/lib/core/grouping.ts`, Stage chrome, drop rules, tests, DESIGN.md, and the Proposed ADR. Nested `group:` layouts stay a separate noun from ADR-0001.

TRL-30 owns the QML reload crash. `.vscode/settings.json` stays out of this land.

## Acceptance criteria

- [ ] ADR-0020 and DESIGN.md record grouped-by-default pane grouping
- [ ] Core grouping smoke passes (`bun src/lib/core/grouping.smoke.ts`)
- [ ] QML Super+G grouping test passes (`cd svelte-qml && just horizon-fast test_superGTogglesPaneGrouping`)
- [ ] Web Super+G grouping e2e passes (`cd svelte-qml && pnpm test:e2e:horizon --grep "Super\\+G toggles pane grouping"`)
- [ ] Legacy host mirrors grouping; pane ids assigned before Super+G

## Links

[[issue:TRL-29]]
[[file:src/lib/core/grouping.ts]]
[[file:docs/adr/0020-pane-grouping-grammar.md]]
