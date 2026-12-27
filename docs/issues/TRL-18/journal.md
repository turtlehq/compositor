# TRL-18 — Retiring pane ghosts + tab create/close/reorder transitions

Parent epic: `TRL-17` (Flat-layout mock → live app parity, ADR-0009/0010/0011)
Target mock: `docs/artifacts/flat-layout-motion_mockup.html`
ADR: `docs/adr/0010-motion-and-direct-manipulation.md`

## 2026-12-27 — strategist · intake

Triaged the graph against `docs/plans/flat-layout-mock-parity.md`, created epic `TRL-17` with the ordered 1-by-1 parity sequence, and queued `TRL-18` (`proposal,needs-design,mock-supplied`) as the top unblocked code slice. Noted `TRL-12` has `lane-eb59620e-8187-42ee-80cf-19432356d1a4` stuck in `promoting` (15 ops), and `~/Library/Caches/ms-playwright/` already holds Chromium builds `1234/1248/1260` (version check left for Reviewer/QA). Handing `TRL-18` to Designer (adopt path) to extract exact motion states, layering, and reduced-motion rules from the mock before Architect specs AC.

**Look at:** `docs/plans/flat-layout-mock-parity.md`, `docs/artifacts/flat-layout-motion_mockup.html`

## 2026-12-27 — designer · proposal (mock-supplied adopt)

Extracted `docs/artifacts/retiring-ghosts-tab-transitions_design.md` from `docs/artifacts/flat-layout-motion_mockup.html` under design child `TRL-19`. Caught two real-engine constraints vs the imperative mock: (1) retiring pane ghosts must sit behind `#pane-layer`/`#view-layer` (chrome-only, `inert`, stripped IDs) so live view DOM is never duplicated and growing siblings sweep cleanly over the ghost; (2) closing tab clones must mount inside `.horizon-layout-tabgroup__tabs-viewport` outside the `overflow-x: auto` scroller. Running readonly design critique before handing off to Architect.

**Look at:** `docs/artifacts/retiring-ghosts-tab-transitions_design.md`, `docs/artifacts/flat-layout-motion_mockup.html`

## 2026-12-27 — designer · critique & polish

Readonly Design Critic subagent hit `RESOURCE_EXHAUSTED` (429 quota), so completed inline critique against `horizon-layout.css` and `TabGroup.svelte`: confirmed `tab-scroll` is `z-index: 6` (above exit clone `4`), `pane-layer` panes are `z-index: 1` and `view-layer` hosts `z-index: 2` (above ghost layer `0`), and `tabs-viewport` is `position: relative; overflow: hidden`. Caught and fixed 1 major (active tabs are `background: transparent` over `.active-pill` in flat mode, so active-tab exit clones must paint `--hl-tab-active-bg` + border explicitly) and 2 minors (do not double-subtract `scrollLeft`; add nested `GroupPane` last-tab row). Updated `TRL-19` to `queue` and handed off to Architect.

**Look at:** `docs/artifacts/retiring-ghosts-tab-transitions_design.md`

## 2026-12-27 — architect · design → spec

Created spec `TRL-20` (`spec,needs-e2e`) and mirrored machine AC + Mermaid sequence diagram into `docs/issues/TRL-18/summary.md` (`visuals/ghost-and-flip-flow.mmd`). Resolved all three Designer open questions: (1) confirm-before-ghost via Svelte `tick()` diff so host-refused closes spawn zero ghosts/reflow; (2) chrome-only declarative retiring pane ghosts (never clone `#view-layer`); (3) scoped `@keyframes hl-tab-card-in` for flat-stage tabs while preserving legacy `hl-tab-in`. Queueing `TRL-20` for Executor.

**Look at:** `docs/issues/TRL-18/summary.md`, `docs/issues/TRL-18/visuals/ghost-and-flip-flow.mmd`

## 2026-12-27 — executor · spec → impl

Implemented `TRL-20` on `main` across `src/lib/motion.ts`, `src/lib/motion.smoke.ts`, `src/lib/horizon-layout.css`, `src/lib/HorizonLayout.svelte`, and `src/lib/TabGroup.svelte`, and authored `e2e/retiring-ghosts-tab-transitions.spec.ts` (deferred to Reviewer per role contract). Waiting on `pnpm run check` + `bun run test:unit-smoke` verification.

**Look at:** `src/lib/motion.ts`, `src/lib/HorizonLayout.svelte`, `src/lib/TabGroup.svelte`, `e2e/retiring-ghosts-tab-transitions.spec.ts`
- Verification: `pnpm run check` exit 0 (0 errors, 0 warnings); `bun run test:unit-smoke` exit 0 (12/12 files). Playwright spec `e2e/retiring-ghosts-tab-transitions.spec.ts` deferred to Reviewer.

## 2026-12-27 — reviewer · impl → route (`REVIEW: PASS`)

Verified `TRL-20` readonly against `docs/issues/TRL-18/summary.md`: `pnpm run check` exit 0 (`0 errors, 0 warnings`), `bun run test:unit-smoke` exit 0 (`12/12`), `trellis issue check TRL-20` exit 0 (`3/5` automated passed), and `pnpm exec playwright test e2e/retiring-ghosts-tab-transitions.spec.ts --reporter=list` exit 0 (`3 passed, 1 skipped`). Both prose ACs passed line-by-line audit. Recorded 2 minor follow-up notes on strengthening the e2e test (split a pane before test 2 so it doesn't skip; slow transitions in test 1 so mid-flight clone assertion isn't guarded by `if (seenCount > 0)`). Pausing cleanly for human per user instruction.

**Look at:** `e2e/retiring-ghosts-tab-transitions.spec.ts`, `src/lib/HorizonLayout.svelte`, `src/lib/TabGroup.svelte`
