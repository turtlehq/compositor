# Parity log — browser reference ↔ QML

Running record of differences between the deterministic browser harness (`flat-layout-motion_mockup.html` + `src/lib/core`) and the QML renderer. Each entry is classified **accepted** (expected, non-bug) or **bug** (must fix). Add a row when a QML comparison run first diverges.

## Status

| Date | Reference | QML target | Result |
| --- | --- | --- | --- |
| 2026-12-28 | 11 fixtures, 27 screenshots, contract v1 | — | Browser reference captured. Contract solver vs live mock: all pane rects match within 0.5px; content rects match after BR-3 fix. QML spike comparison not yet run against this golden set. |
| 2026-12-28 | 11 fixture expected geometries + reference dumps | `svelte-qml` fixture host (`test/horizon-fixture-parity.test.mjs`) | QML stage geometry matches all 11 fixtures within 0.5px: pane rects, content wells, resizer hit boxes, tab order and active-view state. State parity reads `golden/geometry/*.expected.json` + `*.dump.json`; QML chrome offsets fixed to stop double-counting the 1px pane border on wells/tab bars. |

## Accepted differences

| ID | Area | Difference | Why accepted | Verification rule |
| --- | --- | --- | --- | --- |
| A1 | Font rasterization | System font glyph shapes, antialiasing, and ellipsis cut positions differ between Chromium and Qt | Different text engines; geometry never depends on text metrics | Ignore text pixel diff; assert tab box sizes within 0.5px |
| A2 | Rounded clip AA | `clip-path: inset(… round 10px)` vs QML `Rectangle` clip edge antialiasing differs by a subpixel fringe | Different rasterizers | Ignore ≤1px fringe on radius edges |
| A3 | Glass / backdrop blur | `backdrop-filter` has no QML equivalent; QML uses precomputed alpha tokens + `MultiEffect`/shader | No native backdrop-filter; fixtures pin `material.mode = solid` | Only solid fixtures are pixel-diffed; glass reviewed visually |
| A4 | Overflow fade mask | CSS `mask-image` gradient vs QML overlay gradient / OpacityMask | Same endpoint behavior, slightly different falloff curve | Edge alpha at 0px = 0, at 58px = 1; visual review |
| A5 | Shadow rendering | `box-shadow` vs `MultiEffect` blur kernel | Different compositors | Only on passing overlays; compare bounds not pixels |
| A6 | Tab scroller momentum | Native browser overflow scroll vs QML `Flickable`/`ListView` | Different physics; no fixture exercises momentum | Compare rest scroll offsets and counter visibility |
| A7 | Drop ghost follow | Mock uses 240ms eased retarget; core exports `GHOST_LERP_SPEED = 24` exponential smoothing | Both read as a gliding hint; not yet frame-captured | Add keyframe fixture before enforcing; log result here |

## Open contract deviations (browser reference)

| ID | Area | Description | Owner / resolution |
| --- | --- | --- | --- |
| BR-1 | Keyboard tab switch | `switchPaneTab` animates tab-local slide on ArrowLeft/Right at full motion; structural keyboard mutations (split) stay instant | Confirm with ADR-0010 wording (tab-local motion allowed). QML: animate tab-local, instant geometry. |
| BR-2 | Resizer hit band | Mock spans `gap + 2×4 = 14px`; core default `resizerHitSize = 12px`; QML uses core 12px | Update mock `hitPad` to 3 (centered 12px) or change core default if 14px is intended. Until then, expected geometry uses core 12px; mock dump records 14px. |
| BR-3 | Content inset | Mock `contentRectForPane` previously ignored the 1px pane border (inset 6, size +2); now fixed to inset 7 matching `core/rectSolver.ts` and DOM | Fixed 2026-12-28; goldens regenerated. |
| BR-4 | Retiring ghost duration | Mock `max(90, springResponse × 500)`; core constant `RETIRE_DURATION_MS = 150` | Equal at fixture default response 0.30; keep fixtures pinned or parameterize core helper. |
| BR-5 | Shake budget | Mock shake translate 280ms + danger ring 360ms; core `SHAKE_DURATION_MS = 340` cleanup budget | Contract now exports `shakeTranslateMs 280`, `shakeRingMs 360`, `shakeBudgetMs 340`. |

## Known harness notes

- Motion fixtures fire `sequence` events when the virtual clock first reaches `atMs`; a keyframe at `t = 0` captures the **pre-action** state by design. Instant preset uses `keyframes [0, 1]` so the action fires on the 1ms partial step.
- `scene`/wallpaper backgrounds are out of scope for pixel goldens (fixtures use L0 theme background).
- Pin overlay fixtures capture chassis + workspace reflow; modal scrim is suppressed because the mock opens pin directly in modal then morphs at 120ms, and `t=120` is on the morph boundary.
