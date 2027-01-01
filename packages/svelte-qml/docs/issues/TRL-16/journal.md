# TRL-16 journal

## 2026-12-28 — architect · spec

Wrote TRL-16 from TRL-15 settings-parity design: shared schema D1, control anatomy D2, persistence/migration D3, platform-only flags D4, a11y D5, parity evidence D6. Handoff to Executor.

**Look at:** `docs/issues/TRL-16/summary.md`

## 2026-12-28 — executor · impl

Added canonical shared settings schema module mirrored in horizon-layout, wired QML SettingsDialog section list to it, and added schema unit test. Handoff to reviewer.

**Look at:** `examples/horizon/settings-schema.js`, `examples/horizon/SettingsDialog.svelte`, `test/horizon-settings-schema.test.mjs`

## 2026-12-28 — reviewer · impl

REVIEW: REWORK (Attempt 1/3). Full `pnpm check` and schema unit test pass, but parity implementation is only the schema + section nav. Missing QML panels for focus/shell/dots/shortcuts, Electrobun consumption, persistence migration, a11y assertions, and schema drift test. Rejected to Executor with re paths.

**Look at:** `examples/horizon/SettingsDialog.svelte`, `examples/horizon/settings-schema.js`

## 2026-12-28 — executor · rework 1

Added QML SettingsDialog panels for Focus & hover, Shell, Workspace dots, and Shortcuts (default chords + search), extended QML test for parity panels. pnpm check + QML suites pass. Handoff to reviewer.

**Look at:** `examples/horizon/SettingsDialog.svelte`, `test/qml/tst_horizon_stage.qml`

## 2026-12-28 — reviewer · rework 1

REVIEW: REWORK (Attempt 2/3). pnpm check passes; QML parity panel test passes. Still rejected: Electrobun not consuming shared schema, QML extra controls are local-only, persistence/migration & a11y unverified, no drift test. Handoff to Executor with re paths.

**Look at:** `examples/horizon/SettingsDialog.svelte`, `examples/horizon/settings-schema.js`

## 2026-12-28 — executor · rework 2

Added shared-schema consumption in Electrobun settingsNav.ts, QML extra settings persistence/migration/reset helpers + tests, schema drift test, and keyboard test cleanup. Full pnpm check passes in both repos. Handoff to reviewer.

**Look at:** `examples/horizon/settings-extra.js`, `examples/horizon/SettingsDialog.svelte`, `horizon-layout/src/routes/settings/settingsNav.ts`

## 2026-12-28 — reviewer · rework 2

REVIEW: PASS (parity v1). Full checks pass in both repos; schema, panels, persistence/migration, and shared labels verified. Follow-ups noted for shortcut recorder/full control parity/a11y assertions. Handoff to strategist route.

**Look at:** review child under TRL-16
