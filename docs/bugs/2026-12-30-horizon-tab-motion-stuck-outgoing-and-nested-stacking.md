# Horizon tab motion left outgoing views stuck and nested groups stacked underneath leaves

**Status:** fixed and committed as of 2026-12-30 (commit `84d9db79`)

## Symptom

Three related failures in the tab-motion parity work across Stage and nested
`GroupContent`:

- After a tab switch, the outgoing view host could keep its slide transform or
  stay mounted/visible above the incoming view instead of cleaning up once the
  slide finished. In nested groups the outgoing leaf sometimes never revealed
  the incoming leaf underneath.
- In nested groups, an outgoing **nested group** host could draw below an
  incoming leaf host because the top-level host stayed in its old stacking
  order. The outgoing nested view slid, but the incoming leaf painted over the
  wrong side of the reveal-underneath transition.
- The first active-pill glide after a nested group mounted snapped instead of
  animating, because the initial snapshot ran before that pane's tab node was
  measurable; a repeated geometry transition could also snap an in-flight pill
  back to its target.

## Root cause

- **Confirmed:** Stage and `GroupContent` each had their own copy of the slide
  timing/cleanup logic. Entries were removed from the slide map by a timer whose
  callback only checked the pane id; a rapid interruption or retarget let the
  old timer clear the new slide, or left an entry stuck when the frame reported
  `done` because cleanup was attached only to the timer path. The two copies
  drifted: one stored `outgoingX`, the nested template read `outgoingPx`, so the
  nested group offset was `undefined`/missing and the slide state disagreed with
  the rendered transform.
- **Confirmed:** nested leaf slides were published to Stage but outgoing nested
  **group** slides were not. Stage's `nestedLeafSlideViews` handled leaf view
  ids, while a nested group's outgoing view is an inner `group-view-*` inside
  the top-level group host. Without raising that top-level host in
  `orderedViewIds`, the outgoing nested group could not paint above the incoming
  leaf.
- **Confirmed:** `snapAllNestedPills` could only measure one of two freshly
  mounted panes because one pane's tab node attached a frame later. The 16 ms
  retry existed, but `animateNestedPills` did not recover the previous active
  rect from the pre-transition snapshot, and a later geometry-only transition
  called `snapAllNestedPills` even while a pill tween was active.
- **Contributed:** Svelte/QML effect ordering and offscreen rAF scheduling make
  mount-time snapshot races easy to reproduce in QML tests; the nested pane
  test added a tab immediately after group mount, which exposed the missing
  snapshot rather than hiding it.

## Fix

- `svelte-qml/examples/horizon/tab-motion.js`: added `createTabSlideTrack`
  (clock-injected: `now`, `requestFrame`, `cancelFrame`, `setTimeout`,
  `clearTimeout`, `onChange`, `onPublish`) owning the pane-to-slide map, shared
  rAF, interruption, and per-pane cleanup timers keyed by `startedAt`. Slide
  entries are dropped whenever their frame reports `done`, and timer callbacks
  only clear a slide when its `startedAt` still matches. Stage and
  `GroupContent` both consume this single state machine.
- `svelte-qml/examples/horizon/Stage.svelte`: nested leaf slides are applied on
  `view-slide-<leaf>`; outgoing nested group hosts are raised via
  `nestedSlideGroups`/`raisedHostIds` in `orderedViewIds`. Cleanup identity and
  frame-done drops fixed.
- `svelte-qml/examples/horizon/GroupContent.svelte`: publishes every outgoing
  slide through `onNestedSlides` (`publishNestedSlides`); slide objects carry
  `outgoingPx` and the nested group template reads that field. Added
  `measureNestedTabRect` fallback from the pre-transition active tab so the
  first pill glide animates even when the initial mount snapshot missed a
  pane. Geometry-only transitions skip `snapAllNestedPills` while pill tweens
  are active.
- Tests:
  - `svelte-qml/test/horizon-tab-motion.test.mjs`: resolver, frames, cleanup
    grace, interruption, and `startedAt` identity.
  - `svelte-qml/test/qml/tst_horizon_stage.qml`: Stage reveal-underneath and
    new-tab slide, Stage enter/FLIP/pill/drag opacity/close clone duration,
    nested group host raise and leaf slide, nested enter/FLIP/pill/close leaf
    and pane clone, nested reduced/none behavior.
  - `svelte-qml/e2e/horizon-web.spec.ts`: web reveal-underneath, rapid switch,
    new tab, close clone/FLIP, reduced/instant, and workspace tab/pill/content
    clock parity.

## Verification

- `node --test test/horizon-tab-motion.test.mjs` and the motion node suites:
  27 tests, 26 passed, 1 skipped, 0 failed.
- QML targeted stage suites (`test_tabSlideRevealsUnderneathAndNewTabUsesIt`,
  `test_stageTabEnterFlipPillAndCloseDuration`,
  `test_nestedGroupTabSwitchRaisesHostAndSlides`,
  `test_nestedGroupTabEnterFlipPillAndLeafSlide`,
  `test_nestedGroupReducedAndNoneMotion`): pass.
- `pnpm test:e2e:horizon`: 17 passed, including the rewritten tab-motion and
  workspace-clock specs.
- Full QML stage suite was not claimed here; run
  `node scripts/horizon-check.mjs --stage` before landing.

## Lesson

One motion clock, one state machine, and one cleanup identity. Do not duplicate
slide maps in two components: publish from the child to the host that owns
stacking, key cleanup timers by slide start identity, and drop entries on the
frame that reports `done`. Nested rendering needs the **host** view raised, not
just the inner view translated. For mount-time snapshots, make the transition
able to recover the previous element from the pre-transition snapshot rather
than relying on an effect timer having fired before the user acts. QML tests
should stress immediate mount-then-mutate flows because node attach and effect
timing are not synchronous.
