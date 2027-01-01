# Navigator forced nested group panes into top-level shape

- **Symptom**: With a group containing a nested layout, the navigator listed the inner pane as a flush-left `PANE 1` among the outer panes, repeating an outer label and losing the group hierarchy.
- **Root cause**: (confirmed) `buildNavTree` numbered panes per layout config with `Pane ${idx + 1}`, so every nested group restarted at `Pane 1`. `PrimarySidebar` indented view rows by `node.depth` but rendered pane headers with no depth spacer. A group row click also only toggled collapse instead of activating the group tab as TRL-51 specified.
- **Fix**: Number panes across the whole tree, indent pane headers by depth, and activate the group tab when a group row is clicked (`apps/compositor/src/layout/nav-tree.js`, `apps/compositor/src/components/PrimarySidebar.svelte`).
- **Verification**: `node --test packages/svelte-qml/test/horizon-layout-ops-and-nav.test.mjs` (new nested group pane test) and `node packages/svelte-qml/scripts/verify-static.mjs` pass. Not visually re-captured on Qt/Web for the user's saved workspace state.
- **Lesson**: Tree data with nested panes needs one identity/numbering source and every row kind must consume `node.depth`; do not let per-level counters leak duplicate labels into a global sidebar.
