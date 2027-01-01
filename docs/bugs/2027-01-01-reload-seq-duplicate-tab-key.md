# Reload resets `seq` to 100 and mints duplicate tab keys

## Symptom

After reloading Horizon with a persisted `StageSnapshot`, creating a new tab via `+` or `⌘T` appeared to stop working: the rendered tab strip froze at its previous count while `stageSnapshot` continued appending duplicate IDs (e.g. `p-bot` containing `["v-bot","v-101","v-102","v-103","v-101","v-102","v-103",...]`).

## Root cause

Confirmed via live Qt devtools inspection (`stageSnapshot` + `tree --match tab-v-`): `apps/compositor/src/App.svelte` initialized `let seq = 100` unconditionally even after restoring `savedStage` from `#platform` storage (`QtCore.Settings` / `localStorage`). On the next `handleAddTab` / `Cmd+T` after reload, `v-101` was minted again, colliding with an existing view ID in `pane.config.tabs`. Svelte 5's keyed `{#each ... (tabId)}` and `{#each orderedViewIds as viewId (viewId)}` failed on duplicate keys and froze rendering while subsequent actions persisted the corrupted snapshot.

## Fix

- `apps/compositor/src/model/stage-store.js`:
  - Added `dedupeLayoutNode` and applied it in `deserializeStageSnapshot` (per desk, `pinConfig`, and `groupLayouts`) to self-heal already-corrupted persisted snapshots while preserving the surviving active tab or clamping `activeTabIndex`.
  - Added `nextSeqFromSnapshot(snap, minSeq = 100)` to compute the highest numeric ID suffix across `desks`, `groupLayouts`, `pinConfig`, and view metadata bags.
  - Updated `validateStageSnapshot` to reject raw snapshots with duplicate view IDs within the same desk before deserialization heals them.
- `apps/compositor/src/App.svelte`:
  - Seeded `seq = nextSeqFromSnapshot(savedStage, 100)` and `groupSeq` from restored `groupLayouts`.
  - Added `nextId(prefix)` guarding against collisions in `viewTitles` / `groupLayouts` and replaced raw `` `v-${++seq}` `` / `` `g-${++seq}` `` allocations.
  - Bumped `seq = Math.max(seq, nextSeqFromSnapshot(snap, 100))` in `applySnapshotFromHost`.

## Verification

- `packages/svelte-qml/test/stage-store.test.mjs`: added deduplication, `nextSeqFromSnapshot`, and `validateStageSnapshot` duplicate-rejection tests.
- `packages/svelte-qml/e2e/horizon-web.spec.ts`: added reload-persistence regression test verifying `tab-v-101` persists across reload and subsequent `+` / `Meta+t` mints unique `tab-v-102` / `tab-v-103` with zero errors.
- `just verify-static --with-build` and `just horizon-fast test_addAndCloseTab test_superSpaceSpawnsNewTab` run after editing.

## Lesson

Any persisted entity tree paired with an in-memory monotonic ID counter must **seed the counter from the loaded snapshot** (and reject/heal duplicates at the storage boundary). Otherwise the first post-reload create collides with the first pre-reload ID and breaks keyed UI rendering.
