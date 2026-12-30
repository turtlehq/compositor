# TRL-25: Phase 3 animation tree resolver and settings precedence

**Parent:** TRL-20 · **Spec:** [TRL-20 summary](../TRL-20/summary.md) · **Blocked by:** TRL-21, TRL-22

## Goal

Make Horizon's animation tree the resolver for tunable motion fields and make the precedence between source defaults, persisted settings, and live overrides explicit and tested.

## Scope

- Resolve tree leaves (`global`, `panes`, `panesIn`, `panesMove`, `panesOut`, `tabs`, `tabsIn`, `tabsMove`, `tabsOut`, `overlays`, `overlaysIn`, `overlaysOut`, `workspaces`, `fadeSwitch`) with formula-valued fields and inputs for motion tier/cause.
- Return `enabled`, `durationMs`, `curve`, `style`, `minRatio`, `pointerOnly`, `reduced`; keep reduced/none gating host-owned and intact.
- Precedence: `source defaults < persisted settings (tabGeometryMs, tabCurve, slideCurve, hoverMs, motion tier) < live sheet overrides`. `resetFormulas` clears live overrides only.
- Replace module constants and scattered `resolveAnimationLeaf` overrides in `Stage.svelte`, `App.svelte`, `GroupContent.svelte`, `workspace-motion.js`, `group-motion.js`, and `pin-morph.js` where values should be tunable; shared constants remain source defaults/fallbacks.
- Keep existing settings keys, labels, and curve options working.

## Acceptance

See TRL-25 in `trellis issue show TRL-25`: tree/precedence tests, existing motion helper tests, Qt stage and web e2e checks, reduced gating preserved, settings feed tree without shadowing.
