# Bug reports

One file per fixed bug, so agents can learn from each other's mistakes. **Skim this table before debugging; add to it with every bug fix.**

| Date       | Bug                                                                     | Lesson                                                           |
| ---------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 2027-01-01 | [Horizon QML stage suite red after SEased motion and borderless chrome](2027-01-01-horizon-stage-suite-red-motion-and-chrome.md) | Settle SEased motion with `tryVerify`; keep one motion contract per surface; restore inline values when conditional pointer-events classes leave |
| 2027-01-01 | [Qt requestAnimationFrame missed vsync and capped at 60 Hz](2027-01-01-qt-raf-timer-clock.md) | Drive rAF from one `FrameAnimation` on Qt and pool QML `Timer` objects instead of compiling one per call |
| 2027-01-01 | [Qt interactions reran class parsing and layout on every frame](2027-01-01-qt-class-layout-per-frame.md) | Ignore no-op class and attribute writes; schedule layout from class parsing only when measured box geometry can change |
| 2027-01-01 | [Pin and settings dialogs stayed see-through](2027-01-01-pin-settings-opaque-dialogs.md) | Overlay blur that fails on Qt should fall back to an opaque token plate, not another translucent stack |
| 2027-01-01 | [Super+,/. stayed inside the focused pane](2027-01-01-super-comma-pane-cycle.md) | Super cycle and Alt move share the flattened tab order, including wrap onto the next workspace |
| 2027-01-01 | [Ollama tool batches lost tool replies and cancel did not stop the loop](2027-01-01-ollama-tool-batch-history-and-cancel.md) | Every exit path needs one tool message per tool call; cancel must abort the request and gate mutation |
| 2027-01-01 | [Ollama approvals ran on stale stage state and showed raw arguments](2027-01-01-ollama-approval-stale-revision-and-raw-preview.md) | Preview gated tools with `dryRun`, pass the preview revision as `expectedRevision`, and scope allow-all to the turn |
| 2027-01-01 | [Navigator forced nested group panes into top-level shape](2027-01-01-navigator-nested-pane-indent-labels.md) | Number panes across the whole tree and apply `node.depth` to pane headers as well as view rows |
| 2027-01-01 | [Hot reload drops `Window.activeFocusItem`, disabling shortcuts](2027-01-01-hot-reload-drops-keyboard-focus.md) | Teardown clears `activeFocusItem` to `null`; call `giveFocus(listener)` on mount in `followFocus` when `!listener.focused` |
| 2027-01-01 | [`tw.js` numeric `var(--x)` swallowed `border-[var(--*)]` colors](2027-01-01-tw-numeric-var-swallowed-border-color.md) | Don't include ambiguous `border-*` prefixes in numeric-only `var(--x)` rewrites; `border-[var(--*)]` is a color utility |
| 2027-01-01 | [Reload resets `seq` and mints duplicate tab keys](2027-01-01-reload-seq-duplicate-tab-key.md) | Seed ID counters from persisted snapshots; reject duplicate IDs on validate and dedupe on load |
| 2027-01-01 | [Tab pill desync + pin glass](2027-01-01-tab-pill-scroll-and-pin-glass.md) | Pill from layout minus scroll; frosted overlays need blurred wallpaper + tint, not backdrop-blur alone on Qt |
| 2027-01-01 | [Pin unpin morph race](2027-01-01-pin-unpin-morph-race.md) | Return before sync pin teardown when a morph owns unpin; don't double-insert on `finishPendingUnpin` after restore |
| 2026-12-27 | [Command palette freezes on open](2026-12-27-command-palette-freeze.md) | `Command`'s `value` is the highlighted item, not the search text |
| 2026-12-27 | [Host and menu splits skip `panesIn`](2026-12-27-host-split-skips-panes-in.md) | Drive reflow from solved-rect diffs; host `setConfig()` never called the drop/close animator |
| 2026-12-27 | [`just run` fails with `CopySourceMissing` and leaks Vite](2026-12-27-stage-dev-missing-dist-and-vite-leak.md) | Electrobun copies `desktop/dist/` even in HMR mode; `kill` on `pnpm dev` orphans `vite` |
| 2026-12-30 | [Horizon web preview fails: `getSystemTheme` missing](2026-12-30-platform-web-missing-system-theme.md) | `#platform` maps to separate QML/web modules; keep their exports in parity |
| 2026-12-30 | [Horizon web palette and opacity broken](2026-12-30-horizon-web-palette-opacity.md) | Web needs published DOM `--hl-*` tokens, `#RRGGBBAA` order, and `color-mix()` instead of Tailwind `var(...)/NN` |
| 2026-12-30 | [Horizon pane action menus wrap and clip](2026-12-30-horizon-pane-menu-wrap.md) | Derive menu height from rows; nowrap labels and shrink-0 shortcuts; clamp both axes |
| 2026-12-30 | [Horizon workspace frosted glass lost its blurred backdrop](2026-12-30-horizon-workspace-frosted-backdrop.md) | Glass alpha needs the aligned blurred wallpaper behind the workspace deck; carry it when replacing the shell wrapper |
| 2026-12-30 | [Horizon QML hot reload crashes in `QmlListWrapper::virtualGet`](2026-12-30-horizon-qml-hot-reload-focus-crash.md) | Clear active focus before destroying QML items; a stale `Window.activeFocusItem` leaves `Keys.forwardTo` dangling across reloads |
| 2026-12-30 | [Horizon panes darkened instead of lightening where they overlapped](2026-12-30-horizon-glass-surface-darkens-stacking.md) | Dark glass surfaces are white-alpha, not the dark scrim tint; overlap should raise luminance |
| 2026-12-30 | [Horizon sidebars clipped in compact shell and glass gutter on the wrong side](2026-12-30-horizon-sidebars-compact-clip-and-gutter.md) | Zero-width slots with `overflow-hidden` clip drawers invisibly; a derived `relative` after `absolute right-0` moves the right gutter to the wrong side |
| 2026-12-30 | [Horizon web dialogs lost their frosted plate and looked clipped/shifted](2026-12-30-horizon-web-dialog-plate-clipped.md) | Tailwind preflight `img { max-width: 100% }` clamps root-aligned blur plates, and named-color `/NN` outside Tailwind's 5% scale emits no rule — check computed style/rects |
| 2026-12-30 | [Horizon QML Option/Alt shortcuts did not fire on macOS](2026-12-30-horizon-qml-option-shortcuts.md) | macOS Option rewrites `event.text`/`event.key` (`X` becomes `≈`); resolve chord keys from the physical key code, and test the real composed text |
| 2026-12-30 | [Horizon pane wells and sidebars sat 1px down/right inside bordered cards](2026-12-30-horizon-pane-well-border-offset.md) | QML absolute children start inside the parent border; subtract `borderWidth` from content rects that already include it |
| 2026-12-30 | [Horizon tab motion left outgoing views stuck and nested groups stacked underneath leaves](2026-12-30-horizon-tab-motion-stuck-outgoing-and-nested-stacking.md) | Share one slide track; drop on frame-done and key timers by `startedAt`; publish nested slides so Stage raises the enclosing host; recover pill snapshots from pre-transition state |
| 2026-12-30 | [Horizon vendor core drifted after merge and every commit](2026-12-30-horizon-vendor-core-drift-and-merge-regression.md) | Check core smoke tests after history merges; stamp vendor bundles with the committed source subtree hash, not whole-repo HEAD |
| 2026-12-30 | [Horizon QML nested menu and keyboard-delete clone already fail at efc940b4](2026-12-30-horizon-qml-nested-menu-and-keyboard-clone.md) | Rebuild named QML failures against the claimed-clean baseline before calling them a new regression |
| 2026-12-30 | [Horizon QML hot reload crashes on the next modifier key](2026-12-30-horizon-qml-reload-alt-forwardto-crash.md) | `Window.activeFocusItem === listener` can fail after remount; do not write `Keys.forwardTo` onto the keys listener, and send a key in the reload test |
| 2026-12-30 | [Legacy Super+G no-ops on panes without ids](2026-12-30-legacy-grouping-needs-pane-ids.md) | Layout commands that address a pane by `TabGroupConfig.id` must assign ids first; the renderer clone is not the host config |
| 2026-12-30 | [Horizon light glass sat on the dark solid bed](2026-12-30-horizon-light-glass-black-bed.md) | White-alpha glass needs a same-scheme bed; a black default wallpaper washes light mode and leaves black gutters |
| 2026-12-30 | [Horizon pin-tab drag missed the workspace after the lens rail landed](2026-12-30-horizon-pin-drag-misses-workspace-after-rail.md) | Drag tests must target mapped workspace coordinates after shell insets move the stage |
| 2026-12-30 | [Horizon web workspace-slide test missed in-flight transforms](2026-12-30-horizon-web-workspace-slide-locator-evaluate.md) | Sample mid-animation web transforms with `page.evaluate`; locator helpers can wait out the motion |
| 2026-12-31 | [Qt 6 `MultiEffect` unparented `maskSource` renders alpha=0 and `DEVTOOLS=1` stale import](2026-12-31-qt-multieffect-unparented-masksource-and-devtools-import.md) | Parent `ShaderEffectSource.sourceItem` inside the scene graph so masks don't sample empty; export `./devtools/*` from `@turtle/svelte-qml` |

## Writing one

Name it `YYYY-MM-DD-short-slug.md` and add a row above. Cover:

- **Symptom**: what the user saw
- **Root cause**: mark what was confirmed and what was inferred
- **Fix**: files changed
- **Verification**: what was run, and what was not
- **Lesson**: how to avoid or spot it next time, including wrong turns
