# Visual captures

Durable Qt + Web screenshots and motion clips captured by `just visual-shot` and `just visual-clip`.

## Commands

- **Stills:** `just visual-shot [slug] [out_dir="docs/artifacts/captures"]` → `<slug>-qt.png`, `<slug>-web.png`
- **Clips (MP4 + GIF + `events.json`):** `just visual-clip [slug] --steps "click:id,dblclick:id,rclick:id,hover:id,drag:a->b,zoom:id@1.5:500,key:K,wait:400"` → `<slug>-qt.{mp4,gif}` (headless **30 fps** default, **60 fps / Retina DPR** in `--preset marketing`; supports `--size WxH`, `--dpr 1|1.5|2`, `--fps 60`, `--pace 1.2`, `--zoom-ms 500`, `--cursor-ms 300`, `--slowmo 2`, `--script docs/artifacts/shots/hero.json`) and `<slug>-web.{mp4,gif}`
- Pass `--out-dir rug` for scratch captures you do not want committed.

## Index

| Slug | Qt | Web | Notes |
| --- | --- | --- | --- |
| `latest` | `latest-qt.png` | `latest-web.png` | Latest still snapshot of Horizon Stage |
| `rail-and-tabs` | `rail-and-tabs-qt.mp4` / `.gif` | `rail-and-tabs-web.mp4` / `.gif` | Rail peek (`Inbox`), expand to stage, return to Workbench, sidebar close |
| `hero-marketing` | `hero-marketing-qt.mp4` / `.gif` / `hero-marketing-events.json` | — | Marketing preset demo (`docs/artifacts/shots/hero.json`): studio frame, smooth cursor, click ripples, camera zoom, inline tab menu switches |
