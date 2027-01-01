# Tab active pill desync on overflow; pin overlay missing frost

## Symptom

- Active tab background pill sat on the wrong tabs (often at the left of the strip) while a far-away tab was selected, especially with overflow scroll and collapse-inactive tabs.
- Switching Editor/Logs (or other tabs) could show label state and pill position out of phase.
- Spamming **⌘T / Super+T** left a wide pill over collapsed icon tabs while the new tab was active at the end of the strip.
- Pinned dialog chassis looked like flat alpha grey without frosted blur behind glass material.

## Root cause

**Pill (confirmed):** `measureActiveTabLocalRect` subtracted `scrollX` from `getRect()` deltas after the strip already applied `translate-x(-scrollX)`. On web that double-counted scroll; layout-derived positions in `overflowByPane` were not used for the pill target. Pill animation also started before `refreshOverflow` remeasured widths on the same frame.

**⌘T (confirmed):** `stageApi.addFocusedTab()` (Super+T) mutated tabs without `captureBefore`, so the `$effect` pill path never ran `pills.animate` on insert; only pane-count changes triggered `snapAll`, and the stale wide pill could span several collapsed icons.

**Strip width (confirmed):** The tab viewport used `shrink` while the drag `group-grip` used `flex-1`, so flex gave the grip all free space and the viewport collapsed; overflow math and collapsed icons looked like a broken row after many Super+T inserts.

**Pin glass (confirmed):** `GlassPlate` relied on `backdrop-blur` only. On Qt overlays that path is unreliable; workspace/sidebars already use an aligned, blurred wallpaper image plus tint. Pin chassis also used workspace-local coordinates for wallpaper alignment; measure the chassis in stage space (`getRect`) and use `HL_GLASS.layer1` tint parity with sidebars.

**Unpin vanish (confirmed):** Pinning the last tab in a pane collapses that pane via `removeViewFromLayout` / `simplifyTabGroup`. Unpin looked up the old `paneId` and skipped insert when the pane was gone, then removed the view from `pinConfig` only.

## Fix

- `tab-strip-layout.js`: `activeTabPillRect()` for layout + scroll math.
- `Stage.svelte` / `GroupContent.svelte`: measure pills from overflow layout; snapshot `scrollX` + `overflowTabs` for glide start; run `refreshOverflow` before `pills.animate`.
- `tab-pill-controller.svelte.js`: optional `resolvePrevRect` so active switches glide from the prior tab snapshot (uithing-style translating indicator).
- `Stage.svelte` `addFocusedTab`: same `captureBefore` + reveal contract as click-to-add; pill layout sync generation so rapid inserts do not run stale timers; fallback `pills.animate` when tab signature changes without a snapshot.
- `Stage.svelte` / `GroupContent.svelte`: tab viewport `flex-1 min-w-0` (not `shrink`) so the strip keeps pane width minus chrome.
- Tab strip **cluster** wrapper (`viewport` + `+` + drag grip) as the only `flex-1` row child so `+` is not centered between two `flex-1` siblings.
- `GlassPlate.svelte`: blurred root-aligned wallpaper plate on all targets (keep tint + rim).
- `layout/pin-restore.js`: capture neighbor split hint on pin; edge-insert on unpin when pane collapsed; group pin records restore slot.
- Pin overlay: `attachPinChassis` + stage-space `GlassPlate` origin, `HL_GLASS.layer1` tint.

## Verification

- `node --test packages/svelte-qml/test/horizon-tab-strip-layout.test.mjs` (includes `activeTabPillRect`).
- Manual: `just run`, glass on, many tabs / Editor↔Logs, open pinned preview modal.

## Lesson

For scrolled tab strips, drive the indicator from **layout coords minus scroll**, not mixed DOM rects. For Qt glass overlays, copy the **wallpaper blur + tint** stack, not backdrop-blur alone.