# TRL-15 — Spec: shared ProjectionPicker

**Status:** queue (spec ready for Executor)
**Parent:** TRL-14 cohesion audit, finding F1 · Related: ADR-0004, ADR-0008, `DESIGN.md`
**Labels:** `spec`, `needs-e2e`

## Summary

The same choice (compositor mode, then a starting preset) is built twice: as
`RadioGroup` cards in `CompositorProjectionChooser.svelte` and as `ToggleGroup`
chips in `WorkspaceDesktopModal.svelte`. State, defaults and confirm branches are
duplicated, so fixes land in one and not the other. Replace both with one component.

**In scope:** the picker, its pure selection helpers, both call sites, tests.

**Out of scope:** new modes or presets, copy changes, the icon `ToggleGroup` in
desktop settings, any change to what applying a projection does.

## Architecture

Source: `visuals/projection-picker.mmd`

```mermaid
flowchart LR
  subgraph pure [compositor/projectionSelection.ts]
    P[PRESETS_BY_MODE] --> H[defaultSelection / withMode / fromWorkspace / equal]
  end
  H --> C[CompositorProjectionChooser: owns Enter, Escape, Continue]
  H --> M[WorkspaceDesktopModal: owns Apply + dirty check]
  C -->|"variant=cards"| K[ProjectionPicker.svelte]
  M -->|"variant=compact"| K
  K -->|"bind:value"| C
  K -->|"bind:value"| M
```

### `src/routes/compositor/projectionSelection.ts` (pure)

```ts
export interface ProjectionSelection {
	mode: CompositorMode;
	preset?: LayoutPresetId | FloatingPresetId; // absent for modes without presets
}
```

- `PRESETS_BY_MODE`: per mode, the catalog, default preset, heading and group label.
  A new projection (canvas is next) adds one entry here and needs no picker change.
- `defaultSelection()`: tiling with its default preset.
- `withMode(selection, mode)`: same mode returns the selection unchanged; a new mode
  takes that mode's default preset; a disabled mode is ignored.
- `selectionFromWorkspace(ws)`: falls back to defaults for unknown or disabled values,
  matching today's `$effect` in the modal.
- `selectionsEqual(a, b)`: drives the modal's Apply button.

### `src/routes/ProjectionPicker.svelte`

Props: `value` (`$bindable`), `variant: 'cards' | 'compact'`. Both variants use bits-ui
`RadioGroup`, because exactly one option is always selected.

|                           | `cards` (chooser)          | `compact` (desktop settings) |
| ------------------------- | -------------------------- | ---------------------------- |
| Disabled modes            | shown, "Coming soon" badge | hidden                       |
| Description and reference | shown                      | hidden                       |
| Look                      | today's chooser cards      | today's small outline chips  |

The picker owns no Enter, Escape, Continue or Apply behaviour. Hosts keep their
current callback signatures (`onConfirm`, `onApplyProjection`).

## Edge cases

| Case                                       | Expected                                      |
| ------------------------------------------ | --------------------------------------------- |
| Re-select the current mode                 | chosen preset is kept                         |
| Tiling → Floating → Tiling                 | preset returns to the mode default (as today) |
| Workspace holds a disabled or unknown mode | picker shows tiling; Apply is enabled         |
| Modal reopened after an unapplied change   | selection resets from the workspace           |

## Acceptance criteria

- test:pnpm check
- test:bun run test:unit-smoke (new `src/routes/compositor/projectionSelection.smoke.ts`)
- test:pnpm exec playwright test e2e/projection-chooser.spec.ts (unchanged file)
- test:pnpm exec playwright test e2e/desktop-settings-projection.spec.ts (new): one tab
  stop per group, arrows select, Apply only enabled when the selection differs
- Neither host file references `LAYOUT_PRESET_CATALOG` or `FLOATING_PRESET_CATALOG`

## Coordination

The hand-numbered canvas host spec (`docs/issues/TRL-14-canvas-desktop-host/`) adds a
preset rail to the chooser. Land this first so canvas only adds a `PRESETS_BY_MODE` entry.
