# TRL-88 journal

## 2027-01-01 - strategist · proposal

Opened the second Horizon grouping follow-up batch after TRL-29 landed the first batch. The working context from the prior implementation session listed ten unimplemented UI/UX items and confirmed the foundation is partly present: `wrapViewInGroupInLayout`, `TabGroupConfig.locked` validation and drag guards, `handleNewGroupTab`, `--hl-toolbar-bg`, workspace rename state, and confirm dialogs. The wedge is design and wiring, not new storage.

Scoped the batch as one `proposal,needs-design` UI wedge under epic TRL-2 so Designer can resolve interaction and theme questions before Architecture/Executor. Recorded overlaps rather than creating duplicate work: TRL-28 already tracks workspace close plus drag-reorder (item 6 overlaps its close affordance), TRL-9 covers legacy flat-layout cross-boundary drag (item 9 is Horizon nested Stage drag-out), and ADR-0008 plus ADR-0020 need updates for the solid surface default and the Mod+G wrap-in-group-tab semantic. Flagged the three-noun terminology collision (grouped pane vs group tab vs Navigator group) and the hardcoded pane menu row counts plus workspace tab width estimates as known implementation traps.

**Look at:** TRL-88 (proposal), TRL-29 (closed first batch), TRL-28 (workspace close/reorder overlap), TRL-9 (legacy drag overlap), ADR-0020, ADR-0008, `apps/compositor/src/App.svelte`, `Stage.svelte`, `GroupContent.svelte`, `PrimarySidebar.svelte`, `layout/tab-strip-layout.js`, `layout/nav-tree.js`, `theme/palette.js`, `packages/compositor-core/src/contract.ts`.

**Trap:** the working tree carries the uncommitted TRL-29 grouping batch plus unrelated dirty and untracked files (DESIGN.md, App/Stage/GroupContent, core grouping/operations, docs, tests). The second batch lands on top of that tree; do not revert, stage, or overwrite those paths. Also `tst_horizon_visual.qml` is already modified and palette default changes can break goldens.

**Teach:** batch 2 is mostly "group tab" (nested layout tab in `groupLayouts`) rather than the ADR-0020 grouped pane, so design must name the nouns cleanly before wiring chords or Navigator drag. The default material flip spans contract defaults, settings JSON validation, both stores, dialog state, and component fallbacks; changing only one leaves saved and fresh sessions inconsistent. Lock already exists in core and drag guards, but enforcement is narrow, so the spec must define the full locked mutation set and keep unlock reachable.
