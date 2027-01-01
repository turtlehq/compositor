---
version: alpha
name: Horizon workspace motion + settings dialog
description: Design artifact for TRL-2 (parent TRL-1) — retargetable workspace slide, an inert outgoing layer, and a token-coherent resizable settings dialog
source:
  tool: greenfield
  mock: docs/artifacts/horizon-workspace-motion-settings_mockup.html
colors:
  background: "#0a0909"
  popover: "#1f1d1c"
  card: "#242120"
  muted: "#363331"
  accent: "#3c3937"
  tab-active: "#464341"
  foreground: "#ece7e2"
  muted-foreground: "#9a918a"
  border: "#4a4542"
  border-strong: "#5e5854"
  primary: "#ece7e2"
  primary-foreground: "#0c0c0c"
  destructive: "#f06a62"
  ring: "#5ab6f8"
  resize-glyph: "#9a918a8c"
typography:
  body:
    fontFamily: system-ui, -apple-system, "Segoe UI", sans-serif
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  section-title:
    fontFamily: system-ui, -apple-system, "Segoe UI", sans-serif
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
  field-label:
    fontFamily: system-ui, -apple-system, "Segoe UI", sans-serif
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  field-description:
    fontFamily: system-ui, -apple-system, "Segoe UI", sans-serif
    fontSize: 12px
    fontWeight: 400
    lineHeight: 19px
  nav:
    fontFamily: system-ui, -apple-system, "Segoe UI", sans-serif
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
  nav-group:
    fontFamily: system-ui, -apple-system, "Segoe UI", sans-serif
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
  mono:
    fontFamily: ui-monospace, "SFMono-Regular", Menlo, monospace
    fontSize: 12px
    fontWeight: 400
    lineHeight: 19px
rounded:
  sm: 4px
  md: 6px
  lg: 8px
  dialog: 16px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
components:
  dialog:
    backgroundColor: "{colors.popover}"
    borderColor: "{colors.border}"
    borderWidth: 1px
    borderRadius: "{rounded.dialog}"
    width: 960px
    height: 680px
    minWidth: 352px
    minHeight: 288px
    breathingRoom: "32px total (16px per side)"
  dialog-sidebar:
    backgroundColor: "{colors.background}"
    width: 200px
    narrowWidth: 152px
    padding: "{spacing.md}"
    narrowPadding: "{spacing.sm}"
    borderRight: "1px solid {colors.border}"
  dialog-main:
    backgroundColor: "{colors.popover}"
    paddingInline: "{spacing.2xl}"
    narrowPaddingInline: "{spacing.lg}"
    paddingBlockEnd: "{spacing.2xl}"
  section-card:
    backgroundColor: "{colors.card}"
    borderColor: "{colors.border}"
    borderRadius: "{rounded.lg}"
    paddingInline: "{spacing.lg}"
  field-row:
    paddingBlock: "{spacing.md}"
    columnGap: "{spacing.xl}"
    rowGap: "{spacing.sm}"
  nav-item:
    backgroundColorActive: "{colors.accent}"
    hoverBackground: "{colors.accent}99"
    borderRadius: "{rounded.md}"
    paddingInline: "{spacing.sm}"
    paddingBlock: 6px
  select-trigger:
    height: 32px
    minWidth: 160px
    borderRadius: "{rounded.md}"
    backgroundColor: "transparent"
    hoverBackground: "{colors.accent}99"
  json-editor:
    backgroundColor: "transparent"
    color: "{colors.foreground}"
    font: "{typography.mono}"
  resize-handle:
    hitSize: 20px
    glyphSize: 10px
    glyphInset: 3px
    color: "{colors.resize-glyph}"
  overlay:
    backgroundColor: "{colors.background}99"
    backdropBlur: 4px
  workspace-deck:
    durationMs: 400
    easing: easeOutCirc
    translate: x
  workspace-outgoing:
    opacity: 1
    pointerEvents: none
    accessibility: hidden
---

# Design: Horizon workspace motion + settings dialog follow-ups

**Status:** Design complete — ready for Architect
**Parent:** TRL-1 (svelte-qml)
**Design issue:** TRL-2
**Mock:** [horizon-workspace-motion-settings_mockup.html](./horizon-workspace-motion-settings_mockup.html)

> **Update:** the current runtime keeps the two-card retarget model in `workspace-motion.js` (incoming/outgoing layers, retarget from current x), but drives both layers from the shared resolved tab motion clock (`tabGeometryMs` default 170, `tabCurve` default `snappy`) so workspace content matches the workspace tab strip. References to 400 ms / `easeOutCirc` below are the original design record.

## Overview

This wedge closes four QA findings on the recent QML Horizon stage work without expanding scope: make workspace switching interruption-safe, stop the outgoing transition from duplicating the live stage tree, restore the settings dialog's resize affordance, and finish the dialog's accessibility labels. The look stays anchored to `examples/horizon/tokens.js` / `HORIZON_THEME` (dark L0–L3 Horizon ladder), not the raw webcontainer-client palette, while keeping the webcontainer dialog's anatomy and density.

**Decisions locked here**

| ID | Decision | Choice |
| --- | --- | --- |
| D1 | Token mapping | **Horizon semantic tokens win** for colour, radius, and focus ring. Keep webcontainer anatomy, spacing rhythm, control sizes, and section structure. |
| D2 | Settings resize | **Restore resizable pane.** Pointer drag + keyboard arrows on a labelled bottom-right handle; 960×680 default; max `stage − 32px` (16px breathing room per side); effective min `min(352, maxW) × min(288, maxH)`; size persists for the session. |
| D3 | Workspace motion | Keep **400ms x-translate ease-out-circ** for `full` motion. Direction follows target order (higher desk enters from right; lower enters from left). No inner Stage entrance motion during the switch. Keyboard-triggered switches are instant. **Motion waiver:** user explicitly requested ease-out-circ for the workspace slide; this intentionally differs from `docs/motion.md` §2 spatial ease-in-out guidance (same curve for both layers, 400ms, one continuous relative motion). |
| D4 | Rapid switch | **Retarget from the current offset**, never snap to a fresh edge. The in-flight incoming stage becomes the new outgoing stage at its sampled x; the next stage enters adjacent in the direction of travel. |
| D5 | Outgoing layer | The outgoing workspace is **visual-only and absent from the live/a11y/test tree**: no pointer/keyboard/focus, no duplicate accessible nodes or `objectName` matches. Prefer a static snapshot; an inert ignored wrapper is the fallback. |
| D6 | Dialog motion | Settings dialog mounts/unmounts instantly (no entrance animation), matching current focus/exit semantics. Any future transition must follow `docs/motion.md` and reduce to instant under `reduced`/`none`/system reduced motion. |

## Design research

- Sibling artifact: [`docs/artifacts/text-selection-phone_mockup.html`](./text-selection-phone_mockup.html) — self-contained HTML mock pattern, inline CSS tokens, minimal JS, interactive option switch.
- Motion rules: [`docs/motion.md`](../motion.md) — leaving faster than arriving, ease-out for arrival, reduced motion section 6, what should animate.
- Token source: [`examples/horizon/tokens.js`](../../examples/horizon/tokens.js) — `HL`, `HORIZON_THEME`, `HORIZON_METRICS` (L0–L3 ladder, radiusLayer1 16, radiusLayer2 10, accent `#5ab6f8`).
- Source design reference: `~/turtle/os/webcontainer-client/src/lib/components/settings-dialog.svelte` — sidebar groups, resizable pane, Edit as JSON, close button, field card.
- Codebase anchors: [`examples/horizon/App.svelte`](../../examples/horizon/App.svelte) (workspace deck + `SettingsDialog` wiring), [`examples/horizon/SettingsDialog.svelte`](../../examples/horizon/SettingsDialog.svelte), [`examples/horizon/Stage.svelte`](../../examples/horizon/Stage.svelte), [`test/qml/tst_horizon_stage.qml`](../../test/qml/tst_horizon_stage.qml).

Token mapping from webcontainer-client roles to Horizon semantic roles:

| Source role | Horizon token | Value | Note |
| --- | --- | --- | --- |
| `--color-background` | `background` | `#0a0909` | Darker than source `#0a0a0a`; matches L0. |
| `--color-foreground` | `foreground` | `#ece7e2` | Horizon fg, not pure white. |
| `--color-muted-foreground` | `muted-foreground` | `#9a918a` | Group headings, descriptions. |
| `--color-border` | `border` | `#4a4542` | Dialog edge, dividers, card edge. |
| dialog surface | `popover` | `#1f1d1c` | Replaces source `--color-background` dialog bg. |
| section body | `card` | `#242120` | Replaces source fg-7% mix. |
| hover/active tray | `accent` | `#3c3937` | Replaces source fg-5%/10% mixes. |
| primary controls | `primary` / `primary-foreground` | `#ece7e2` / `#0c0c0c` | Switch, focus foreground. |
| destructive / error | `destructive` | `#f06a62` | JSON parse error strip. |
| focus ring | `ring` | `#5ab6f8` | Horizon accent; 2px focus-visible outline. |
| dialog edge | `rounded.dialog` | `16px` | Matches `HORIZON_METRICS.radiusLayer1`; replaces source 8.4px. |

## Colors

The dialog is a translucent frosted pane on a dimmed workspace. `background` at 40% tints the sidebar; the dialog and main column are transparent over the frosted plate; `card` holds the active section's field rows with a subtle `border` edge; `accent` is the only hover/active fill on nav items, buttons, and opens the focus ring to `ring`. `muted-foreground` carries group captions, descriptions, and icon tints; `foreground` carries section titles, labels, and values. `destructive` is reserved for invalid `settings.json` feedback. `resize-glyph` is `muted-foreground` at 55% for the corner handle. Hover fills use `accent` at 60% for nav/select rows and full `accent` for buttons; active nav uses full `accent`. The overlay is `background` at 60% (`#0a090999`) plus a 4px backdrop blur.

## Typography

System sans stack, compact desktop density. Section title 14px/500; field label 13px/500; description 12px/19px regular; nav and group captions 13px and 12px; JSON editor monospace 12px/19px. No uppercase transforms inside the dialog except existing workspace chrome.

## Layout

- Dialog default 960×680, centered in the stage with 32px total breathing room (16px per side); clamped to `maxW = min(960, stageW − 32)` × `maxH = min(680, stageH − 32)`; effective minimum `min(352, maxW) × min(288, maxH)` so tiny stages never overflow.
- Sidebar 200px (152px when dialog width ≤ 576px), padding 12px (8px narrow), 1px right border; nav scrolls, "Edit as JSON" pinned at bottom. Main padding is 32px (16px narrow) horizontal and 32px bottom.
- Main column starts content 44px below the top edge so the 28px close button never overlaps scrolling rows; padding 32px horizontal / 32px bottom (16px narrow).
- Section header then an 8px-radius card with 16px inline padding. Field rows are 12px block padding with 24px column gap and 8px row gap; label block flexes and control stays `shrink-0` right-aligned.
- Fields stack vertically; control wraps below label only when the stage is very narrow.
- Workspace deck: the workspace card's inner body is a clipped 1:1 horizontal stage; workspace buttons stay in the status bar unchanged.

## Elevation & Depth

Three surfaces only: L0 background (`#0a0909`), the frosted dialog plate, and the section card (`#242120`), plus `accent` controls above card. The dialog container is transparent with `shadow-2xl`; its `GlassPlate` draws a blurred, saturated copy of the L0 wallpaper aligned to root coordinates, an alpha tint (`#1f1d1c` at 76%), and the same hairline `HL_GLASS.borderHover` rim used by the context menu and pin chassis. The overlay is the dark scrim (`background` 60% + 4px backdrop blur).

## Shapes

Local radius scale derived from the webcontainer source and Horizon metrics: dialog 16px (`HORIZON_METRICS.radiusLayer1`), section card 8px (source editor-pane radius), controls and nav items 6px (source `radius − 4px`), icon tiles 4px (`HORIZON_METRICS.radius`). Switch pill; resize glyph is a 10×10 right/bottom corner inside a 20×20 hit area. Icon sizes: nav 14px, close 14px, chevrons 12px, workspace icon 12px.

## Components

| Component | Anatomy | States | Maps to codebase |
| --- | --- | --- | --- |
| Workspace deck | clipped relative container; one live incoming `Stage`; one visual-only outgoing layer; shared x offset | rest, sliding right (target higher), sliding left (target lower), retargeting, reduced/none instant | `examples/horizon/App.svelte` (`wsOutgoing`, `wsOffset`, `wsDir`, `easeOutCirc`, `switchDesk`) |
| Workspace button | icon + label (collapsed to 28px icon-only), active border/tray, inline rename input on dblclick | idle, hover, active (`aria-pressed` at switch start), collapsed (keeps `aria-label`), renaming | `App.svelte` status bar `ws-btn-N` |
| Settings dialog shell | overlay scrim; centered pane; sidebar; main; resize handle | closed, opening (instant), open, resizing, closing via X/Escape/overlay | `SettingsDialog.svelte` `Dialog.Overlay`/`Dialog.Content`/`Dialog.Close` |
| Section nav | group captions + buttons with icon + label; active tray; JSON toggle | idle, hover, active (`aria-current=page`), focus-visible, JSON active | `SettingsDialog.svelte` `settings-nav-*`, `settings-json-toggle` |
| Field row | label + description + right control | idle, focus-within, disabled (control-level) | `SettingsDialog.svelte` rows; `Switch`, `Select`, buttons |
| Select control | value text + 16×20 chevron tile; right-aligned; min 160px | idle, hover border/tray, open, focus-visible, disabled | `btn-material`, `btn-rim`, `btn-motion-tier` + Select.Content panel |
| Icon picker | wrapped 28×28 icon buttons in `bg-background/40` tray; toggle button carries `aria-expanded` | toggle closed/open, pressed (`aria-pressed`), hover, focus-visible | `SettingsDialog.svelte` `ws-icon-picker`, `ws-icon-*`, `btn-ws-icon` |
| Resize handle | 20×20 hit target `settings-resize-handle` bottom-right; 10×10 corner glyph at 3px inset; `aria-valuetext` = current size; `aria-describedby` hint | idle, hover (foreground tint), dragging, keyboard-focus-visible, pointercancel | Restored in `SettingsDialog.svelte`; `settingsSize` bound from `App.svelte` using `rootSize` |
| JSON editor | `settings.json` title, error strip, mono textarea filling rest | empty, valid, invalid (error strip), focus-visible | `SettingsDialog.svelte` `settings-json-editor`, `settings-json-error` |

## Interaction matrix

| Input | States | Output |
| --- | --- | --- |
| Click workspace button while idle | full motion, target index > current | outgoing layer snapshot/adornment slides left; incoming Stage enters from right; 400ms ease-out-circ; both settle at rest; outgoing layer removed |
| Click workspace button while idle | full motion, target index < current | mirrored: incoming enters from left, outgoing exits right; same duration/curve |
| Click workspace button mid-transition | retargeting, same or opposite direction | active/pressed workspace updates at switch start; no position snap; the in-flight incoming Stage is promoted to outgoing at its current x; new Stage starts one card width adjacent in travel direction; single 400ms ease-out-circ from current state; exactly one live incoming Stage + one inert outgoing layer alive |
| Click workspace button | motion tier `reduced`, `none`, or system `prefers-reduced-motion: reduce` | instant switch; no outgoing layer mounted; incoming x = 0; active button updates; `None` distinct from `Reduced` in label but both instant for workspace slide |
| Outgoing workspace layer mounted | any transition frame | pointer/keyboard/focus do nothing on it; `aria-hidden`/excluded from a11y tree; not returned by duplicate `objectName` lookups; at most one live Stage, one inert snapshot/layer; no fifth-panel or hidden live panel in the tree |
| Open settings via status-bar gear / context menu | closed → open | centered dialog sized `min(default, stage−32)` centered at 32px margin; focus moves to `settings-nav-workspace`; overlay scrim visible |
| Close settings via X / Escape / overlay click | open → closed | immediate unmount; focus returns to `btn-settings` unless a rename input took focus |
| Click Rename in Workspace section | open, `wsRenaming` | Settings closes instantly without stealing focus back to gear; status-bar inline rename input receives focus seeded with current custom name (empty + placeholder for default numeric name) |
| Click section nav | UI mode, section changes | header title/description and section card swap; active nav gets `aria-current=page`; JSON error cleared |
| Click "Edit as JSON" | UI ↔ JSON | JSON draft re-serialized on entering; valid live edits apply; invalid parse shows `settings-json-error` and leaves last valid settings intact |
| Drag resize handle | pointer down + move | dialog width/height update live clamped to 352×288 min and stage−32 max; handle stays anchored bottom-right; no page scroll; pointer capture persists |
| Focus resize handle + Arrow keys | keyboard | ArrowLeft/Right ±16px width, ArrowUp/Down ±16px height; Shift ±64px; clamped; dialog stays centered |
| Open / close settings again in session | size persisted | dialog reopens at last user size (clamped to current stage); section resets to Workspace and view to UI |
| Close settings while JSON is invalid | JSON draft invalid, dialog open | closes immediately; last valid settings remain; error discarded; reopening regenerates `settings.json` from live settings |
| Stage resizes while settings open | dialog open | dialog clamps to new `stage − 32` max and effective min; stays centered; content scroll remains usable |
| Open settings mid-workspace-slide | transition in flight | workspace slide continues behind scrim to settlement; settings receives focus; deck ignores pointer/keyboard while open |
| Workspace switch from keyboard | keyboard activation | switches instantly (no outgoing layer, x = 0), per `docs/motion.md` §1; active button updates |
| Motion tier or system reduced-motion changes mid-slide | transition in flight | active transition cancels and settles at target immediately; outgoing removed; future switches instant while effective tier is reduced/none |
| Rename commit (Enter or blur) | rename input open | trimmed value; empty/whitespace falls back to workspace number; input closes; focus returns to workspace button; settings already closed |
| Rename cancel (Escape) | rename input open | previous label preserved; input closes; focus returns to workspace button |
| Collapsed inactive workspace button | collapse on, inactive | 28px icon-only button still exposes `aria-label` = workspace name and `aria-pressed="false"`; active button keeps label visible |
| Pointer cancel during dialog resize | dragging | drag ends at last valid clamped size; pointer capture released; no stuck resize state |
| Icon picker toggle / close | picker open | `btn-ws-icon` toggles `aria-expanded`; choosing an icon updates pressed state and keeps picker open; section change or dialog close resets picker closed |
| Choose icon in picker | picker open, button pressed | workspace icon updates in status bar and picker pressed state; `aria-pressed` true on chosen icon |
| Choose Material/Rim/Motion select | closed, open, keyboard | Space/Enter opens menu; Arrow moves; Enter selects; label and live stage update; Escape closes menu |
| Toggle Collapse inactive tabs | on/off | switch state updates; inactive labels collapse/expand in status bar |
| Invalid edits in JSON | parse/type/unknown icon error | error strip appears below `settings.json` title; text remains editable; no partial invalid values applied |

## Accessibility

- **Focus order:** open → `settings-nav-workspace` → nav items in group order → `settings-json-toggle` → `settings-close` → active section controls in DOM order (Rename, Icon, picker icons when open; Layout actions; Tabs switch; Look selects; Motion select) → `settings-resize-handle` → back to first nav item. Focus is trapped inside the dialog; Escape closes and restores focus to the triggering button. `ws-rename-input` takes focus when rename starts.
- **Labels / roles:** dialog `role=dialog`, `aria-modal=true`, accessible name `Settings`; close button `aria-label="Close settings"`; active nav `aria-current="page"`; workspace buttons keep `aria-label` = workspace label and `aria-pressed` even when collapsed; icon picker toggle uses `aria-expanded`, each icon button has `aria-label` = icon name + `aria-pressed`; selects `aria-label` per field and expanded state while open; switch `aria-label="Collapse inactive tabs"`; JSON textarea `aria-label="settings.json"` with `aria-invalid` and `aria-describedby="settings-json-error"` when invalid; error strip has `role="alert"`; resize handle is a `role="button"` with `aria-label="Resize settings window"`, `aria-valuetext` current `W × H`, and `aria-describedby` arrow-key hint; workspace status bar is a labelled group, not a `tablist` (buttons use `aria-pressed`).
- **Motion:** workspace slide is suppressed for `reduced`, `none`, and system `prefers-reduced-motion` (match media changes cancel in-flight slides to target). Keyboard-triggered switches are instant per `docs/motion.md` §1. Settings dialog has no entrance/exit animation (instant); switch thumb transitions use motion-safe gating only. Waiver for 400ms ease-out-circ workspace slide is recorded in D3.
- **Targets & contrast:** close 28×28, resize hit 20×20 (glyph 10×10), nav rows ≥30px tall, select 32px, icon tiles 28×28. Foreground `#ece7e2` on popover `#1f1d1c` and muted `#9a918a` on card `#242120` remain AA for their sizes; focus ring `#5ab6f8` is 2px against the control edge.
- **Outgoing transition layer:** excluded from the a11y tree and focus/pointer order; no duplicate accessible names or stage test nodes during the 400ms slide.

## Do's and Don'ts

**Do**

- Preserve the webcontainer dialog's information architecture, sidebar grouping, field-row rhythm, and JSON escape hatch.
- Use Horizon semantic theme tokens (`bg-popover`, `bg-card`, `text-foreground`, `border-border`, `bg-accent`) so light/dark theme switches work with the rest of svelte-qml.
- Keep one live `Stage` in the workspace deck; transition layers are presentational only.
- Cancel/retarget from current pixel offset; never reset to `offset = 1` for a second click.
- Test focus order, Escape, overlay close, select keyboard path, resize clamp, and JSON error state in QML and web.

**Don't**

- Don't reintroduce raw webcontainer colors or an 8px dialog radius against the Horizon 16px shell.
- Don't mount a second interactive Stage with duplicate `objectName`s or accessible nodes for the outgoing workspace.
- Don't animate the settings dialog on open/close in this tile.
- Don't add motion when the user chose `reduced`/`none` or the OS requests reduced motion.

## Open for Architect

- Choose the outgoing-layer technique: preferred static snapshot (`grabToImage`/render snapshot) or inert Stage wrapper with accessibility ignored and distinct internal names. Outcome is fixed by D5; mechanism is yours.
- Decide where session dialog size lives when `SettingsDialog` is conditionally unmounted (`{#if settingsOpen}`): lift `settingsSize` to `App.svelte` and bind it, or keep the component mounted without exit motion. Either is acceptable if D2 persistence holds.
- Map continuous-strip retarget state in `App.svelte`: keep one shared x offset and a single visual outgoing layer; retarget duration stays 400ms with `easeOutCirc` from the current sampled position; no jump >1px.
- Keyboard resize semantics: arrow keys ±16px, Shift ±64px, `preventDefault` so the page does not scroll; clamp before assigning.
- Mirror the mock/real JSON validation rules before applying any field: object shape, material/rim/motion enums, boolean `collapseInactiveTabs`, workspace object shape, name string, icon in `wsIconChoices`; no partial application on error.
- On settings open/close, reset section to Workspace and mode to UI, regenerate JSON from live settings, and reset icon-picker closed; on close, restore focus to the opener unless rename takes focus.
- Clamp on stage resize while open and cancel/settle active workspace slides when effective motion becomes reduced/none.
- Keep `node --test test/horizon-stage.test.mjs` green and extend it for retargeting, outgoing a11y exclusion, resize clamp (including tiny stage effective min), JSON error/aria-invalid, and rename focus return.

## Handoff checklist

- [x] `docs/artifacts/horizon-workspace-motion-settings_design.md` (this file, DESIGN.md format)
- [x] `docs/artifacts/horizon-workspace-motion-settings_mockup.html` (self-contained; CSS vars mirror YAML tokens)
- [ ] Paths in design issue TRL-2 `describe` SUMMARY (set on handoff)
