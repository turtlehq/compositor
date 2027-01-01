# Ladybird chrome spike examples

Svelte sources for the Ladybird QML chrome spike:

- `App.svelte` — Phase 1 Svelte tab list sidebar (`LADYBIRD_QML_TAB_STRIP`).
- `HorizonStage.svelte` — Phase 2 Horizon page-area wrapper (`LADYBIRD_HORIZON_STAGE`).
- `main.qml` — standalone preview for `App.svelte`.

Progress, architecture, verified flows, and known gaps are documented in the
Ladybird checkout at `UI/Qt/QmlChromeSpike.md`.

Rebuild bundles from `svelte-qml/`:

```sh
APP=examples/ladybird/App.svelte OUT_DIR=dist/ladybird node build.mjs
APP=examples/ladybird/HorizonStage.svelte OUT_DIR=dist/ladybird-horizon node build.mjs
```

Copy `dist/ladybird/app.mjs` to `UI/Qt/SvelteTabStrip/app.mjs` and
`dist/ladybird-horizon/app.mjs` to `UI/Qt/HorizonStage/app.mjs` in the Ladybird
checkout, then rebuild Ladybird (the bundles are compiled into `ladybird.qrc`).
