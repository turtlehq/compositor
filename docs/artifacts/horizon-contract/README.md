# Horizon layout contract — reference harness, anatomy, motion, QML mapping

Deterministic reference package for the flat keyed Horizon layout (ADR-0009 / ADR-0012). The live mock stays the visual reference; this folder turns it into repeatable fixtures, solved geometry, frame-by-frame motion captures, and an explicit QML implementation contract.

## Six artifacts

| # | Artifact | Where |
| --- | --- | --- |
| 1 | **Deterministic fixture + frame harness** | `flat-layout-motion_mockup.html` (harness bar bottom-left) + `fixtures/*.json` + `scripts/capture-horizon-goldens.mjs`. Pause/step 1/60s, scrub, replay, dump geometry JSON, guides overlay, reduced/instant fixtures. |
| 2 | **Anatomy / ontology sheet with numbers** | [anatomy_aid.html](anatomy_aid.html) (human-readable, interactive-free page) + typed contract `src/lib/core/contract.ts` (`LAYOUT_TOKENS`, `MOTION_TOKENS`, `LAYER_STACK`, `ENTITIES`, `VISUAL_STATES`, `TEXT_ROLES`) |
| 3 | **Motion catalog with timelines** | [motion-catalog.md](motion-catalog.md) + [motion-contact-sheet.html](motion-contact-sheet.html) + `golden/keyframes/` |
| 4 | **Interaction + hit-testing map** | [interaction-map.md](interaction-map.md) |
| 5 | **QML mapping contract** | [qml-mapping.md](qml-mapping.md) |
| 6 | **Golden reference set** | `golden/rest/*.png`, `golden/keyframes/*.png`, `golden/geometry/*.{expected,dump}.json`, [parity-log.md](parity-log.md) |
| + | **Interactive explorer** | [contract-explorer.html](contract-explorer.html) — fixture geometry workbench (drag resizers, live JSON), scrubbable tab-switch/reflow motion lab, drop-zone hit-tester, layer anatomy, QML mapping filter. Loads `fixtures.bundle.js`; open via file:// |

## Default app settings (2026-12-28)

Locked by user, stored as `DEFAULT_APP_SETTINGS` in `src/lib/core/contract.ts` and mirrored as `DEFAULT_SETTINGS` in the mock (Reset restores them):

- **Layout/Motion:** Translate + Clip · Drag: Out Expo · Dur `0.40s` · Damp `1.00` · Slow-Mo off
- **Tabs:** Tab: Snappy · `170ms` · Fade: Old · Collapse inactive tabs on
- **Look:** Glass · Rim: Lit · Blur `40px` · Scrim `0%` · Photo: Mountain Dusk

Fixtures still declare their own `motion` / `material` explicitly so golden captures stay pinned; fixture mode resets the wallpaper to L0 and material/rim to the fixture's values.

## Using the harness

Open `../flat-layout-motion_mockup.html` in a browser (file:// works; `fixtures.bundle.js` is loaded relatively).

- **Fixture select + Apply** loads a fixture at `t = 0` into a deterministic virtual clock (60 Hz frame = `16.667ms`).
- **▶ / ⏸** plays or pauses the virtual clock in real time; **◀ / ▶|** step exactly one frame; **⟲** replays the sequence from 0.
- **Scrub** sets the virtual clock time (`frame × 1000/60`), replaying actions due up to that time.
- **Guides** overlays pane rects, padding, content rects, tab bar band, radii, resizer hit bands, and 25% drop edge bands.
- **Dump JSON** copies/downloads solved rects, DOM rects, z-order, tokens, active states, virtual time. Also `window.__horizonHarness.dumpGeometry()`.

URL parameters (used by headless capture):
`?fixture=<id>&t=<ms>&guides=1&chrome=0` — `chrome=0` hides the harness bar and mock chrome for pixel-identical screenshots.

Programmatic API (`window.__horizonHarness`):
`listFixtures()`, `applyFixture(id)`, `scrubTo(ms)`, `stepFrames(n)`, `stepMs(ms)`, `replay()`, `play()`, `pause()`, `setGuides(bool)`, `dumpGeometry()`, `exportGeometryJson()`, `getState()`, `ready`.

## Fixture format

```jsonc
{
  "fixture": "root-split-3pane",
  "version": 1,
  "viewport": { "w": 1440, "h": 900 },          // L1 workspace-card border box
  "layout": { "root": { /* LayoutConfig.root */ } },
  "views": { "editor": { "title": "Editor", "icon": "code", "text": "…" } },
  "regions": { "paneIds": ["p1","p2","p3"], "labels": { "p1": "top-left editor" } },
  "motion": {
    "preset": "full",                            // full | reduced | instant
    "reflowMode": "clip",                        // clip | scale | instant
    "easing": "expo",                            // spring | expo | quint | inout | back
    "springResponse": 0.30, "springDamping": 1.0,
    "tabEasing": "snappy", "tabDurMs": 170
  },
  "material": { "mode": "solid", "rim": "hairline" },
  "sequence": [{ "atMs": 0, "action": { "type": "switchTab", "paneId": "p1", "index": 1 } }],
  "keyframes": [0, 57, 113, 170],
  "guides": false
}
```

Supported sequence actions: `switchTab {paneId, index}`, `closeTab {paneId, viewId}`, `splitRight {paneId}`, `pinOpen`, `pinDock`. Events fire when the virtual clock first reaches `atMs`; `t = 0` captures pre-action state.

Fixtures shipped (11): `root-split-3pane`, `single-pane-tabs`, `tab-strip-overflow`, `quad-grid`, `narrow-min-split`, `motion-tab-switch`, `motion-close-tab`, `motion-reflow-split`, `instant-tab-switch`, `reduced-tab-switch`, `motion-pin-morph`.

## Commands

```bash
bun scripts/build-horizon-fixtures.mjs            # validate fixtures → fixtures.bundle.js + golden/geometry/*.expected.json
bun scripts/build-horizon-fixtures.mjs --check    # fail if generated files are stale
bun scripts/capture-horizon-goldens.mjs           # write screenshots + live geometry dumps
bun scripts/capture-horizon-goldens.mjs --check   # verify pixel + geometry goldens (tolerance 0.01)
bun src/lib/core/contract.smoke.ts                # pure contract invariants (also picked up by test:unit-smoke)
```

Also wired as package scripts: `fixtures:build`, `fixtures:check`, `goldens:capture`, `goldens:check`.

## Boundaries

- The mock duplicates the pure solver for standalone file:// use; `golden/geometry/*.expected.json` is solved by `src/lib/core/rectSolver.ts` via `contract.ts`, and the capture script asserts mock-vs-core pane rects match within 0.6px.
- QML consumes fixtures + core, not the DOM. See [qml-mapping.md](qml-mapping.md) and [parity-log.md](parity-log.md).
- `golden/rest/root-split-3pane-guides.png` is the annotated geometry reference.
