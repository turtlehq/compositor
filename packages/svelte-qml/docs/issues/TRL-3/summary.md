# Spec: Horizon workspace slide retarget, inert outgoing layer, and resizable settings dialog

**Issue:** TRL-3 (spec) · **Design:** TRL-2 · **Parent proposal:** TRL-1
**Design contract:** [horizon-workspace-motion-settings_design.md](../../artifacts/horizon-workspace-motion-settings_design.md) · [mockup](../../artifacts/horizon-workspace-motion-settings_mockup.html)

## Goal

Close the TRL-1 QA findings in the QML Horizon stage without expanding scope: interruption-safe workspace slide, an inert outgoing visual layer, restored resizable settings pane with keyboard support, full settings JSON validation and a11y labels, and Horizon token coherence.

## Decisions locked by TRL-2

- **D1** Horizon semantic tokens win over raw webcontainer colors; keep webcontainer anatomy/density and local radii (dialog 16, card 8, control/nav 6, icon tile 4).
- **D2** Settings dialog is resizable again: pointer drag + keyboard arrows; default 960×680; max `stage − 32px` (16px per side); effective min `min(352, maxW) × min(288, maxH)`; session-persistent size via lift to `App.svelte`.
- **D3** Workspace slide stays 400ms x-translate `easeOutCirc` for `full` motion. Direction follows target order. Keyboard-triggered switches are instant. Motion waiver for ease-out-circ recorded in design D3.
- **D4** Rapid switch retargets on a continuous strip; never snap to a fresh edge.
- **D5** Outgoing layer is visual-only and inert: one live `Stage`; outgoing is ignored by a11y/focus/pointer and removed on settle.
- **D6** Settings dialog mounts/unmounts instantly; no entrance/exit animation.

## Workspace deck contract

State machine: [workspace-slide-state.mmd](./visuals/workspace-slide-state.mmd)

```mermaid
stateDiagram-v2
    [*] --> Rest
    Rest --> Sliding: switchDesk(target, pointer) full motion
    Rest --> Rest: switchDesk(target, keyboard/reduced/none) instant
    Sliding --> Retargeting: new switch during slide
    Retargeting --> Sliding: promote in-flight incoming to outgoing at current x; new incoming adjacent
    Sliding --> Settling: t >= 400ms
    Retargeting --> Settling: reduced motion / system pref change
    Settling --> Rest: remove outgoing layer; x=0; one live Stage
```

### Pure module: `examples/horizon/workspace-motion.js`

Extract pure helpers for unit testing and reuse by `App.svelte`:

- `WORKSPACE_SLIDE_MS = 400`
- `easeOutCirc(t)` — clamps to `[0,1]`, returns `sqrt(1 - (t-1)^2)`.
- `slidePlan({ activeIndex, incomingX, nextIndex })` — returns `{ dir, outgoingStartX, incomingStartX, outgoingEndX, incomingEndX }` where x is in card widths:
  - `dir = nextIndex > activeIndex ? 1 : -1`
  - `incomingEndX = 0`, `outgoingEndX = -dir`
  - on idle (`incomingX = 0`): `outgoingStartX = 0`, `incomingStartX = dir`
  - on retarget (in-flight incoming at `incomingX`): `outgoingStartX = incomingX`, `incomingStartX = incomingX + dir`
- `slideFrame({ startIncomingX, startOutgoingX, endOutgoingX, elapsedMs, durationMs })` — returns `{ incomingX, outgoingX, done }` with `easeOutCirc`, `outgoingX` interpolating to `endOutgoingX`.

### Live layer rules

- Exactly one live `Stage` (`workspace-incoming`) at all times; active workspace button `aria-pressed` updates at switch start; `config` switches immediately.
- Outgoing wrapper (`workspace-outgoing`) is present only while sliding; wrapper carries `aria-hidden="true"` (maps to `Accessible.ignored`), `enabled=false` / `pointer-events-none`, contains no focusable or interactive descendants, and is unmounted on settle. Preferred implementation: static snapshot of outgoing layout; minimum acceptable: inert wrapper with no live stage/accessibility roles and no duplicate pane/tab nodes in a11y tree.
- On retarget: previous live incoming becomes the outgoing layer at its sampled `incomingX`; new incoming enters at `incomingX + dir`; single 400ms `easeOutCirc` restarts from sampled positions. No discontinuity > 1px at retarget for the outgoing layer.
- `switchDesk(index, cause = 'pointer')`: `cause === 'keyboard'` skips animation; `motionTier !== 'full' || systemReduced` skips animation. If effective motion becomes reduced/none/system-reduced during a slide, cancel rAF, settle target at x=0, remove outgoing.
- Transition wrapper geometry must use absolute `left-0 top-0 w-full h-full` (not `inset-0`) so svelte-qml lays out the Stage subtree; `translate-x-[Npx]` drives x.

## Settings dialog contract

### Files and state

- `examples/horizon/SettingsDialog.svelte`: restore `settings-resize-handle` inside `Dialog.Content` (20×20 hit, 10×10 corner glyph, 3px inset, `role="button"`, `aria-label="Resize settings window"`, `aria-valuetext` current size, `aria-describedby` hint). Re-add pointer capture handlers (`onpointerdown`/`move`/`up`/`cancel`) and keydown ArrowLeft/Right/Up/Down ±16px, Shift ±64px, `preventDefault`.
- Lift dialog size to `App.svelte` as `settingsSize = $state({ width: 960, height: 680 })` (or bindable prop) so closing/reopening with `{#if settingsOpen}` keeps the last clamped size for the session. Clamp on open, pointer/keyboard resize, and when `rootSize` changes.
- Clamp function: `maxW = max(1, stageW - 32)`, `maxH = max(1, stageH - 32)`, `minW = min(352, maxW)`, `minH = min(288, maxH)`; return `{ width: min(max(w,minW),maxW), height: min(max(h,minH),maxH) }`.
- `settingsSize` resets only on full app reload.

### JSON validation module `examples/horizon/settings-json.js`

Pure helpers:

- `snapshotSettings({ workspaceName, workspaceIcon, material, rim, motionTier, collapseInactiveTabs })` → pretty JSON matching current shape:
  `{ workspace: { name, icon }, material, rim, motion, collapseInactiveTabs }`.
- `applySettingsJson(text, current)` → `{ ok: true, next }` or `{ ok: false, error }`, validating all before apply:
  - root object; `material` ∈ `glass|solid`; `rim` ∈ `lit|hairline`; `motion` ∈ `full|reduced|none`; `collapseInactiveTabs` boolean.
  - `workspace` optional object; `workspace.name` optional string; `workspace.icon` optional string in `wsIconChoices`.
  - No partial mutation on any error.
- `SettingsDialog.svelte` uses these helpers; error strip `settings-json-error` has `role="alert"`, `Textarea` has `aria-label="settings.json"`, `aria-invalid` true on error, `aria-describedby="settings-json-error"` while error shown.

### A11y and interaction fixes

- Collapsed workspace buttons keep `aria-label={wsLabel(di)}` and `aria-pressed` (status bar remains a group, not `tablist`).
- Icon picker toggle `btn-ws-icon` has `aria-expanded`; each `ws-icon-*` has `aria-label` and `aria-pressed`.
- `beginRenameDesk`: closes settings without focus restoration stealing from rename; focus `ws-rename-input`, seed custom name or empty + placeholder for default number. Commit on Enter/blur (trim; empty → number), cancel on Escape; focus returns to the workspace button; settings stays closed.
- Focus order/trap/Escape/overlay close/return to opener remain green; section change/close resets picker and JSON error; reopening resets active section to Workspace and view to UI while keeping `settingsSize` and live settings.
- Select controls remain bits `Select` (keyboard Space/Arrow/Enter/Escape); primary buttons/selects use Horizon semantic classes (`bg-popover`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-accent`, `destructive`/`ring` via HL accent where needed).

## Dependencies map

- `examples/horizon/App.svelte` — workspace deck state, new `workspace-motion.js` helpers, SettingsDialog prop bindings (`bind:size`), workspace button aria, rename focus sequencing, context menu/settings triggers unchanged.
- `examples/horizon/SettingsDialog.svelte` — resize restore, JSON helper use, a11y attrs, icon picker aria, token classes.
- `examples/horizon/workspace-motion.js` (new) — pure slide plan/frame/ease.
- `examples/horizon/settings-json.js` (new) — pure snapshot/validate/apply.
- `examples/horizon/tokens.js` — no new palette; reference `HL` / `HORIZON_THEME`; resize glyph from `HL.muted` alpha if needed.
- `src/icons/lucide.js` — existing added icons (`chevrons-up-down`, `braces`, `palette`, `panels-top-left`); no new icons expected.
- `test/horizon-motion.test.mjs` (new) — pure motion unit tests.
- `test/horizon-settings-json.test.mjs` (new) — validation/snapshot tests.
- `test/qml/tst_horizon_stage.qml` + `test/horizon-stage.test.mjs` — QML interaction coverage.
- `e2e/` smoke (`pnpm test:e2e`) — existing regression gate; no new e2e spec required for this wedge beyond QML suite.

## Acceptance criteria

Machine-checked criteria (also on TRL-3):

- `test:pnpm check`
- `test:node --test test/horizon-stage.test.mjs`
- `test:node --test test/horizon-motion.test.mjs`
- `test:node --test test/horizon-settings-json.test.mjs`
- `test:PW_REUSE=1 pnpm test:e2e`

Behavioral contract is the 9 criteria on TRL-3; key assertions for Executor:

1. Continuous strip retarget, direction, 400ms easeOutCirc, active pressed at switch start, keyboard cause instant, reduced/none/system reduced instant, mid-slide motion change settles, no retarget snap >1px.
2. Outgoing layer inert (aria-hidden/Accessible.ignored, enabled=false, pointer-events-none, no focusable descendants), at most one live Stage, removed on settle, no duplicate semantic pane/tab tree.
3. Resize handle + pointer/keyboard clamp (max `stage−32`, effective min), pointercancel, stage resize reclamp, session persistence via App-lifted `settingsSize`.
4. JSON validation all-or-nothing per module; aria-label/aria-invalid/describedby + role=alert.
5. Rename focus sequence + collapsed workspace aria + icon picker aria + dialog focus trap/escape/opener return.
6. Horizon semantic tokens only; documented radii; no raw webcontainer palette.
