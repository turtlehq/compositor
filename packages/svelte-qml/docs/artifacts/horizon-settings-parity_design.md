---
version: 0.1
name: Horizon desktop settings parity
description: Shared settings architecture and UI contract across QML SettingsDialog and Svelte/Electrobun SettingsModal.
colors:
  background: "#0a0909"
  surface1: "#161414"
  surface2: "#242120"
  surface3: "#363331"
  popover: "#1f1d1c"
  border: "#5e5854"
  text: "#ece7e2"
  muted: "#9a918a"
  accent: "#5ab6f8"
typography:
  label: { family: system-ui, size: 13px, weight: 500 }
  desc: { family: system-ui, size: 12px, weight: 400 }
  mono: { family: ui-monospace, size: 11px, weight: 400 }
rounded:
  dialog: 16px
  card: 8px
  control: 6px
  tab: 4px
spacing:
  unit: 6px
  dialogPad: 12px
components:
  dialog:
    background: "{colors.popover}"
    radius: "{rounded.dialog}"
  sectionCard:
    background: "{colors.surface2}"
    border: "{colors.border}"
    radius: "{rounded.card}"
  control:
    radius: "{rounded.control}"
    accent: "{colors.accent}"
---

# Horizon desktop settings parity — TRL-15

## Overview

TRL-14: make QML `examples/horizon/SettingsDialog.svelte` and the
Svelte/Electrobun `horizon-layout` `SettingsModal.svelte` expose the same
settings model, section order, labels, defaults, and controls. Keep native
rendering differences; share schema/labels/default values so behavior matches.

## Section map (shared order)

1. **Workspace** — name, icon, reset workspace.
2. **Layout** — split root, move main, close neighbor, 7 panes, pane min ratios, nesting depth.
3. **Tabs** — collapse inactive, all tabs as icons, tab gap/height/toolbar height, overflow behavior.
4. **Focus & hover** — dim other panes, hover opacity, focused pane accent, inactive edge/brightness.
5. **Theme & wallpaper** — theme preset, color scheme, surface material (solid/glass), glass blur/saturation/contrast/scrim, wallpaper gallery/upload/URL, brand inset layers.
6. **Shell** — status row clock position, logo toggle, left/right sidebar visibility/width, workspace strip style, workspace dots options.
7. **Shortcuts** — searchable action list with recording, overrides, reset/unbind, conflict hints, default chords from image 2–4 set.
8. **Footer** — Reset all to defaults; brand `TurtleOS Desktop v0.0.1`.

## Shared model

Single canonical settings schema (keys/defaults/ranges/options) consumed by both
surfaces: `workspaceName`, `workspaceIcon`, `themePresetId`, `colorScheme`,
`surfaceMaterial`, `glass*`, `baseBackdrop`, `baseImageUrl`, `brandInsetLayers`,
motion/tab/focus/shell/workspace-dot fields, `shortcutOverrides`. JSON import /
export uses the same key names in both builds.

## Control anatomy

- Row = label + optional description left; control right; 1px subtle divider.
- Selects: padded trigger + menu (`p-1`, rounded 6px, check on selected).
- Sliders: numeric badge is an editable input; double-click resets to default.
- Switches: compact track, accent when on; label always programmatically bound.
- Shortcut recorder: badge/chord button, reset, unbind; Esc cancels capture.
- Wallpaper: tile gallery with preview/labels + upload + URL fallback.

## Interaction matrix

| State | Input | Output / motion |
| --- | --- | --- |
| Open settings | gear button / cmd+shift+, | Dialog opens at last size, previous section or Shortcuts |
| Switch section | nav click / arrow keys | Content swaps, focus stays in nav, no exit animation on section swap |
| Edit control | pointer / keyboard | Value updates live and persists immediately |
| Reset all | footer button | All settings return to canonical defaults, confirmation not required |
| JSON mode | edit JSON | Validate all-or-nothing; role=alert on error; apply updates controls |
| Shortcut capture | click chord, press keys | Records normalized chord; Esc cancels; conflicts flagged |
| Close | Done / X / Escape / scrim | Returns focus to opener (gear/toggle) |

## Accessibility

- Focus order: dialog title/close → section nav → content controls → footer reset; Escape closes and returns focus to opener; focus trap inside dialog.
- Every control has label association; sliders expose min/max/step/value text; switch role/checked; select menu keyboard navigable.
- Shortcut recorder announces recording via role=status; rejects modifier-less keys with hint.
- Motion respects `prefers-reduced-motion` and Horizon `motionTier`; reduced/none skips dialog/menu transitions.
- Contrast uses token pairs; selected states use accent border/ring plus non-color cues (check/weight).

## Do's and Don'ts

- Do share labels/defaults/schema module; don't duplicate string maps across builds.
- Do keep existing Horizon tokens (`HL`, `HL_GLASS`, shadcn semantic vars).
- Don't hide QML-only settings; expose parity sections in both builds.
- Don't animate section swaps; only dialog/menu enter/exit.

## Open for Architect

- Placement of shared schema module (svelte-qml shared package vs mirrored JSON) and build sync.
- Which settings are host-specific (Electrobun devtools/reload/browser zoom) and should be marked platform-only in schema.
- Migration of persisted QML/Electrobun localStorage/settings JSON keys.
- Shortcut registry unification: horizon-layout catalog as source vs shared config.
