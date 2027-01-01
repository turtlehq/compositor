# Pin unpin morph closed pin layout while animation still running

## Symptom

Unpinning a tab back to its restored grid slot with motion enabled could snap the pin overlay shut and mutate `pinConfig` in the same frame the morph started, fighting `animatePinRect` and occasionally leaving duplicate or missing tabs.

## Root cause

`handleUnpinActiveTab` called `insertViewAtPinRestore`, started `beginTransfer` + `animatePinRect`, then fell through to immediate `removeViewFromLayout` on `pinConfig` and `pin.closePin()` without returning. The morph `onDone` also called `finishPendingUnpin`, which tries to push the view onto the workspace again after restore already inserted it.

## Fix

- `apps/compositor/src/App.svelte`: extract `commitUnpinPinLayout(viewId)`; on morph path `return` after starting the animation; `onDone` uses `takePendingUnpin()` + `commitUnpinPinLayout` only (no second insert).

## Verification

- `pnpm check`: exit 0
- `trellis issue check TRL-51`: pass
- Manual pin/unpin with restore slot: not re-run in this pass (reviewer QA)

## Lesson

When a transfer animation owns teardown, **return before synchronous layout commits** and keep a single finalize path that does not re-apply work the morph prelude already did.