# Spec: QML/Electrobun settings parity for Horizon desktop

**Issue:** TRL-16 (spec) · **Design:** TRL-15 · **Parent proposal:** TRL-14
**Design contract:** [horizon-settings-parity_design.md](../../artifacts/horizon-settings-parity_design.md) · [mockup](../../artifacts/horizon-settings-parity_mockup.html)

## Goal

One canonical settings schema + section map shared by `svelte-qml/examples/horizon/SettingsDialog.svelte` and `horizon-layout/src/routes/settings/*` so both builds expose the same settings, labels, defaults, validation, and JSON shape without duplicate drift.

## Contract

- **D1 Shared schema module**: extract canonical sections/keys/defaults/labels/ranges/options + `platformOnly` flags into a shared JSON/JS module (mirrored/synced between repos or shared package); both settings surfaces consume it. Section order: Workspace, Layout, Tabs, Focus & hover, Theme & wallpaper, Shell, Workspace dots, Shortcuts; footer brand `TurtleOS Desktop v0.0.1`.
- **D2 Control anatomy**: selects have padded trigger + padded menu; sliders numeric badge is editable input and double-click resets default; switches labeled; shortcut recorder records/override/reset/unbind with Esc cancel; wallpaper gallery + upload + URL fallback.
- **D3 Persistence/migration**: existing persisted settings keys migrate without loss; JSON mode validates all-or-nothing before applying, exposes role=alert errors; reset all restores canonical defaults including shortcut overrides.
- **D4 Platform-only settings**: devtools/reload/browser zoom flagged `platformOnly` and rendered disabled/annotated on unsupported host rather than removed from schema.
- **D5 A11y**: focus trap + Escape returning focus to opener; labels associated; slider semantics min/max/step/value; recorder live status; reduced-motion skips dialog/menu transitions.
- **D6 Parity evidence**: shared schema unit test covers both surfaces' catalog/labels/defaults; QML stage test + web build cover settings sections; no missing/extra keys between builds.

## Acceptance criteria

- test:node --test test/horizon-stage.test.mjs
- test:node --test test/horizon-settings-json.test.mjs
- test:node --test test/horizon-motion.test.mjs
- Shared settings schema: canonical section map, keys/defaults/labels/ranges/options consumed by QML SettingsDialog and Svelte/Electrobun SettingsModal; platform-only settings flagged; JSON import/export key names match.
- Settings UI parity: sections Workspace, Layout, Tabs, Focus & hover, Theme & wallpaper, Shell, Workspace dots, Shortcuts in same order/labels/defaults; control anatomy padded selects, editable slider badge + double-click reset, labeled switches, shortcut recorder/reset/unbind, wallpaper gallery/upload/URL.
- Persistence/migration: existing QML and Electrobun settings JSON/localStorage migrate without data loss; invalid JSON all-or-nothing with role=alert; reset all restores canonical defaults.
- A11y: dialog focus trap/Escape return focus to opener, labeled controls, slider min/max/step/value semantics, shortcut recorder live status, reduced-motion skips transitions; QML + web parity tests extended.
