# TRL-24: Phase 2 geometry and token formula sheet

**Parent:** TRL-20 · **Spec:** [TRL-20 summary](../TRL-20/summary.md) · **Blocked by:** TRL-21, TRL-22, TRL-23

## Goal

Move Horizon radii, gaps, padding, insets, tab metrics, and content rect inputs into the formula geometry sheet and make them live-tunable in Qt and web using the route selected by TRL-23.

## Scope

- Defaults for `HORIZON_METRICS` stay in source; geometry formulas derive at least `paneInset`, `paneRadius`, `workspaceRadius`, and content rect x/y/w/h from pane rect, border, padding, tab header (`tabBarHeight + headerGap` when visible), toolbar (`toolbarHeight + headerGap` when visible), and optional side/bottom insets.
- Replace hardcoded `rounded-[10px]`, `rounded-[4px]`, `rounded-[16px]`, `px-[6px]`, and duplicate static metric reads used for tuned surfaces with resolved sheet values.
- Wire resolved tokens to the renderer via the chosen route (CSS vars + Qt `tw.js` var resolution or reactive JS token state), including subscriber re-apply/re-layout on change.
- Feed resolved geometry options into `contentRectForPane` and sidebar/toolbar geometry.
- Preserve current defaults: L0 zero radius, L2 pane/sidebar cards 10px, inner wells 4px, 6px gaps (middle shell row `px-[6px]`, workspace stage `outerPadding={0}`).
- Regenerate keyframe/visual fixtures if defaults produce any diff; explain diffs.

## Acceptance

See TRL-24 in `trellis issue show TRL-24`: geometry formula tests, Qt stage and web e2e live token checks, keyframe fixture match, hardcoded tuned values removed, default geometry preserved.
