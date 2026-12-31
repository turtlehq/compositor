# Legacy Super+G no-ops on panes without ids

**Status:** fixed

## Symptom

On the SvelteKit demo at `http://127.0.0.1:7777/`, Super+G and **Toggle pane grouping** did nothing. The Terminal pane kept its tab bar. The same commands worked on Horizon Stage.

## Root cause

- **Confirmed:** the demo `LayoutConfig` stores tab groups with `tabs` and `activeTabIndex` only. HorizonLayout assigns `TabGroupConfig.id` on an internal clone.
- **Confirmed:** `LayoutHandle.toggleActivePaneGroup` and `leaveActivePaneGroup` looked up the active pane, then returned when `pane.id` was missing.
- **Confirmed:** Horizon Stage panes already carry ids, so Qt and the web preview hid the miss.

## Fix

`createLayoutHandle` clones the scoped layout, runs `ensureTabGroupIds`, then toggles or leaves by the assigned pane id. `src/lib/core/grouping.smoke.ts` covers an id-less one-tab pane.

## Verification

- `bun src/lib/core/grouping.smoke.ts`
- Live SvelteKit demo: select Terminal, Super+G hides the Terminal tab bar, Super+G restores it
- Horizon Stage Super+G was already covered by QML and web e2e

## Lesson

Layout commands that address a pane by `TabGroupConfig.id` must assign ids first. A host can render without ids because the renderer clones them; keyboard commands that read the host config cannot.
