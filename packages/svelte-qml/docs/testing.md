# Testing

How we catch regressions on **Node (mock renderer)**, **QV4 (real Qt JS engine)**, and **Web**.

## Quick reference

**Run tests in the VM:** `just test-vm`, or `just test-vm menus` for one name. See [In the VM](#in-the-vm).

| Gate | Command | What it covers |
| ---- | ------- | -------------- |
| All but glass, on Linux | `just test-vm` | The unit, mount, touch, selftest and browser rows below, one run at a time |
| Unit + mock renderer | `just test` / `pnpm test` | Layout, Tailwind, scroll, spread contract, passthrough allowlist, portal, phase-1b behaviors |
| Bundle | `pnpm check` | `just test` + `node build.mjs` |
| QML mount matrix | `just test-qml-mounts` | Every demo entry + full `App.svelte` tab tour under offscreen QV4 (`qmltestrunner`) |
| QML headless smoke | `just local-selftest` | Counter increments, then Bits tab landmark (`main.qml --selftest`) |
| QML touch | `just test-touch` | Scroll + touch on `test/qml/TouchApp.svelte` |
| Runtime seam | `just test-runtime` | Native `SvelteQml.Runtime` plugin under offscreen Qt (`test/qml/tst_runtime.qml`): paths, files/modes, keychain file fallback, notifications stub, tokens, service spawn/health/restart/logs |
| Runtime app wiring | `node --test packages/svelte-qml/test/runtime-api.test.mjs packages/svelte-qml/test/horizon-runtime-{config,bootstrap,app}.test.mjs` | `#platform` runtime absent/web/capability semantics, client config + onboarding helpers, clean-install hub bootstrap, Trellis connect wiring and onboarding gates via `test/runtime-fixture.mjs` |
| Web e2e | `pnpm test:e2e` | Bits dropdown in Chromium (DOM only) |
| Horizon web | `just test-horizon-web` | Horizon web target in Chromium: pane fullscreen from the pane header icon, menu, context menu, shortcut, Escape, and nested groups; 24px tab sizing, borderless toolbar field, hide tab bar/toolbar, animated toolbar presence, pane-level app sidebars beside content with animated open/close; Super+G/Super+Shift+G pane grouping; formula sheet live edit, invalid fallback, reset, and `horizon-formula-sheet:v1` persistence on a `DEVTOOLS=1` web build, plus a default web build that leaves `window.horizonFormulas` unset (`e2e/horizon-web.spec.ts`) |

For a side-by-side look on a Mac, `just showcase --no-glass` turns off Apple glass and the browser frost, so both hosts draw the plain panel. `just test-glass` still uses the plugin.

Horizon web target: build it with `APP=examples/horizon/App.svelte OUT_DIR=dist/horizon node build.mjs --web` (or run `just horizon-web`). `test/theme.test.mjs` asserts `src/platform.js` and `src/platform-web.js` expose the same runtime exports. `test/web-classes.test.mjs` covers the browser-only class lowering (safe-area expansion plus var-opacity → `color-mix()`); `test/horizon-palette.test.mjs` covers palette/web token publication.

**Fast Horizon loop while iterating:** target the test you touched instead of rerunning the full suite after every edit:

```bash
just horizon-fast test_workspacePlusAndDebugStats
just horizon-check --stage --jobs 4            # full QML stage suite, sharded (default max 4)
pnpm test:e2e:horizon --grep "workspace plus"  # one Playwright case
```

`just horizon-fast [test...]` builds once, runs the pure Horizon Node tests and the named QML stage test(s), and skips visual/browser gates. Run the full QML gate (`just horizon-check --stage --visual`) and `just test-horizon-web` once at the end. The stage suite lists its `test_*` functions automatically and shards them round-robin across `--jobs N` `qmltestrunner` processes (default `min(4, cores)`); use `--jobs 1` for serial logs. If a sharded run reports a named test failure, `horizon-check` retries only those tests serially once before failing, absorbing animation-timing flakes under CPU contention.

**Horizon changes require both targets.** Qt and the browser build the same `examples/horizon/App.svelte`, so verify the QML gate **and** the browser target rather than claiming done from one alone. `just test-horizon-web` runs the Horizon Playwright spec; use the live web preview (`just run` / `just horizon-web`) for visual checks. Add a web regression case whenever you add or change Horizon interaction; a QML-only test is not enough. If a change touches the legacy SvelteKit host (`src/routes`), mirror and verify it there separately.

**Runtime seam (TRL-482) is desktop-only by design.** Qt supervises the embedded runtime via `SvelteQml.Runtime`; Web reports runtime capabilities absent and Settings shows "Desktop only" instead of onboarding. Both targets share the `#platform` runtime exports (asserted by `test/theme.test.mjs`), and `qmltestrunner` mounts skip runtime bootstrap side effects so stage/visual suites stay hermetic. Run `just test-runtime` (and the Node runtime tests above) after touching `native/runtime/`, `src/runtime-api.js`, `src/platform*.js`, or `apps/compositor/src/runtime/`.

`just test-haptic` builds and tests the native `SvelteQml.Haptic` module on any host. Real ticks run on Linux through `turtle-haptic` with the udev rule and on macOS through `NSHapticFeedbackManager`; elsewhere and in the browser they are a no-op. `test/force-touch.test.mjs` covers the force-drag state machine and `--no-haptic` gating. To feel it on a Force Touch Mac, run `just run`, deep click and drag a pane, then repeat with `--no-haptic` to confirm it is off.

`just selftest` on the VM is the same Counter + Bits hop as `local-selftest`, synced via `just sync`.

## In the VM

`just test-vm` copies the project as it is now to the `svelte-qml` VM and tests it there, so no test windows open on the Mac and turtleOS's own platform gets tested. It starts the VM if needed.

- `just test-vm menus pickers` runs only `test/menus.test.mjs`, `e2e/menus.spec.ts` and so on. `--repeat=3` runs them three times; `--from=DIR` tests another copy, such as a plain HEAD to compare with.
- One run at a time. A second one says that it waits, then starts.
- Only what failed is printed. The full output stays in the VM, in the folder named on the last line.
- The tests go before the VM's desktop, which otherwise keeps its processors busy. They use the Mac's Node version and Playwright's own browser, not the VM's.
- The VM shares the Mac's processors. When the Mac is overloaded, tests with time limits fail there too: check `uptime` before you believe a timeout.

Still on the Mac: `just test-glass`, and `just test` before a release, since fonts and text keys differ.

## Spread-attribute integrity (bits + QML)

**Problem:** `bits-ui` spreads DOM-shaped props (`type: 'button'`, `aria-*`, …) onto `<button>` / `<box>`. On QML those tags are `QQuickRectangle` items. Assigning unknown keys to the QML item used to **throw at mount** and blank whole tabs.

**Invariant ([ADR-0002](adr/0002-spread-attribute-integrity.md)):** `setAttribute` always records keys on `element.attributes` (Tailwind, a11y, tests). It only calls `assign(element.item, …)` for explicit mappings or the passthrough allowlist.

| Artifact | Role |
| -------- | ---- |
| [`src/renderer-qml-passthrough.js`](../src/renderer-qml-passthrough.js) | `mayPassthroughToQmlItem`, exported `QML_PASSTHROUGH_ATTRS`, `--warn-stored-attrs` helper |
| [`src/renderer.js`](../src/renderer.js) | `setAttribute` implements the invariant |
| [`src/bits/spread-contract.js`](../src/bits/spread-contract.js) | Canonical trigger spread builders; register new spreads here |
| [`test/spread-parity.test.mjs`](../test/spread-parity.test.mjs) | Manual spread key checks on QML renderer |
| [`test/bits-spread-contract.test.mjs`](../test/bits-spread-contract.test.mjs) | Every `TRIGGER_SPREAD_BUILDERS` entry applied without throw |
| [`test/qml/tst_demo_mounts.qml`](../test/qml/tst_demo_mounts.qml) | Integration mount under real V4 |

**When you add `{#snippet child({ props })}` or new spread keys:**

1. Add a builder in `spread-contract.js` and wire the component to import it.
2. Register in `TRIGGER_SPREAD_BUILDERS`.
3. Run `just test` and `just test-qml-mounts`.
4. If the showcase changes, update landmarks in `tst_demo_mounts.qml` (`MountAppShell` tab/landmark arrays).

**Debug:** run QML with `--warn-stored-attrs` to log `svelte-qml: setAttribute stored-only <tag attr>` for keys blocked from passthrough.

Implementation phases and history: [plans/spread-attribute-integrity.md](plans/spread-attribute-integrity.md).

## QML mount matrix detail

`just test-qml-mounts` builds eight bundles under `dist/mount-*` and runs:

| TestCase | Entry | Landmark(s) |
| -------- | ----- | ----------- |
| `MountAppShell` | `examples/App.svelte` | Per-tab: Increment, flex-row, Start, Add, LIVE, Open portal, Notifications |
| `MountCounter` | `Counter.svelte` | Increment |
| `MountFlex` | `FlexPlayground.svelte` | flex-row |
| `MountStopwatch` | `Stopwatch.svelte` | Start, PAUSED |
| `MountEffects` | `EffectsGrid.svelte` | LIVE |
| `MountBits` | `Bits.svelte` | Notifications, Dialog |
| `MountTasks` | `Tasks.svelte` | Add, seeded task title |
| `MountPrimitives` | `Primitives.svelte` | Open portal, Typography scale |

Requires `qmltestrunner` (Qt Test; often ships with Qt 6). macOS Homebrew Qt includes it when the `qttools` component is installed.

## What Web tests do not catch

DOM accepts attributes QML items reject. Spread and **mount** failures are QML-specific; rely on `test-qml-mounts` and `local-selftest`, not Web e2e alone.

## Manual: QML AT-SPI (accessibility)

Automated gates: `node --test test/a11y-parity.test.mjs`, web `pnpm test:e2e` (dialog `getByRole`). **Qt screen readers** are not exercised in CI.

On a Linux host with AT-SPI (Orca) or macOS VoiceOver with Qt accessibility enabled:

1. **Dialog:** `just local-dev` → Bits tab → open **Dialog**. Spoken name should be **Bits Dialog** (from `aria-labelledby` → title text). Tab should stay inside the dialog; Close should be reachable.
2. **Dropdown menu:** Menus & Split → **Dropdown** → arrow through items (one roving focus); choose an item; menu should dismiss.
3. **Calendar:** Calendar tab → inline grid: only **one** day is in the tab order; arrow keys move the active day without adding 42 tab stops.

**Waiver:** Reviewer without AT on the host documents `manual:qml-at-spi waived — <host>` in the issue Verification block. `aria-haspopup` on QML triggers is stored on `element.a11y` only until Qt exposes a bridge mapping (see `src/a11y.js`).

## Trellis agents

Pipeline and stop-hook gates: `.cursor/rules/svelte-qml-verification.mdc`, `pnpm run agent:smoke` (see `.agent/verify.json`). The smoke runs the unit tests, the mount matrix and `local-selftest` in a temporary folder.