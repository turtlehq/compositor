# HyperFrames Compositions (Layer 2)

Two-layer product video pipeline for `turtle-ui`:

1. **Layer 1 — Deterministic 60 fps app capture (`just visual-clip`)**
   - Renders the live Qt Compositor headlessly on a virtual clock (`1920×1200 @ 60 fps`, true 1:1 UI transitions, rounded studio matte, smooth cursor + click ripples, camera pan/zoom) and emits `<slug>-qt.mp4` + `<slug>-events.json`.
   - Use `--ui-speed 0.8` (or `uiSpeed` in `docs/artifacts/shots/<slug>.json`) to subtly slow UI transitions without editing app durations.
2. **Layer 2 — HyperFrames editorial framing (`docs/artifacts/videos/<name>/`)**
   - Wraps the raw Layer 1 MP4 with Turtle brand framing, subtle 3D stage presentation, and event-synced callout beats driven by `events.json`.

## Commands

```bash
# 1. Re-capture Layer 1 hero footage (60 fps virtual clock)
just visual-clip hero-marketing --script docs/artifacts/shots/hero.json

# 2. Sync Layer 1 assets into the HyperFrames composition
cp docs/artifacts/captures/hero-marketing-qt.mp4 docs/artifacts/videos/compositor-hero/assets/
cp docs/artifacts/captures/hero-marketing-events.json docs/artifacts/videos/compositor-hero/assets/

# 3. Validate composition (lint + runtime + layout + motion + WCAG contrast)
npx -y hyperframes check docs/artifacts/videos/compositor-hero --snapshots

# 4. Preview interactively in HyperFrames Studio
npx -y hyperframes preview docs/artifacts/videos/compositor-hero

# 5. Render final delivery MP4 (after preview approval)
npx -y hyperframes render docs/artifacts/videos/compositor-hero --quality high --output docs/artifacts/videos/compositor-hero/out.mp4
```
