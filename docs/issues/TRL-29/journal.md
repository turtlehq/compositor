# TRL-29 journal

## 2026-12-30 · strategist · intake

Human picked pathway A. Filed the uncommitted ADR-0020 grouping batch as TRL-29, with the QML keys crash split to TRL-30 and `.vscode/settings.json` left out. Sequence: land TRL-30, then this issue, then resume TRL-22.

**Look at:** `docs/adr/0020-pane-grouping-grammar.md`

## 2026-12-30 · executor · impl

Verified the ADR-0020 batch on Qt, web, and the legacy host. `bun src/lib/core/grouping.smoke.ts`, `just horizon-fast test_superGTogglesPaneGrouping`, and the Super+G web e2e all passed. Live Horizon web ungrouped Logs and restored the tab bar. Live legacy Super+G hid the Terminal tab bar and Super+G restored it.

Toolbar-token edits were in the same dirty tree and stayed out of this land.

**Look at:** `src/lib/core/grouping.ts`
