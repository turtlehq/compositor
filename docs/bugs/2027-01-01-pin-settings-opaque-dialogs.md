# Pin and settings dialogs stayed see-through

## Symptom

- The pinned dialog and settings dialog showed workspace panes through the plate.
- Backdrop blur on those overlays did not frost the content underneath, so the dialogs read as translucent grey rather than a solid card.

## Root cause

**Confirmed:** Pin chassis used a `GlassPlate` (blurred wallpaper + alpha tint) and settings used a transparent `Dialog.Content` over the same plate. On Qt overlays that blur path is unreliable, and even when the plate mounts the alpha tint leaves the workspace visible.

## Fix

- `App.svelte`: pin chassis is an opaque `--hl-popover` card with a hairline border; drop `GlassPlate`.
- `SettingsDialog.svelte`: opaque `bg-popover` plate and dim scrim without backdrop blur.

## Verification

- QML `test_overlaysUseFrostedPlates` now asserts opaque pin/settings plates
- Visual `test_visualSurfaces` settings shot
- Web e2e glass dialog plate case checks settings has no `settings-blur` and an opaque fill

## Lesson

When overlay blur cannot be trusted, give modal dialogs an opaque token fill instead of another frosted stack.
