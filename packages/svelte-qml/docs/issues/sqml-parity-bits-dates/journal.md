# Journal: bits-ui dates (TRL-129)

## 2026-12-25 — architect · spec

- Wave 2 step 3: **Calendar phase 1** only (grid mount), not DatePicker/Range.
- Spec: `summary.md`; graph AC wired on TRL-129.
- Keyboard/locale depth deferred to follow-up issue after mount green.

## Teach

`@internationalized/date` belongs in a thin **date-math** module; Svelte parts stay dumb grids that call `buildMonthGrid` and emit selection. Popover DatePicker composes later from Calendar + Popover, not inside this slice.

## 2026-12-25 — architect · handoff

- Machine AC on TRL-129: `pnpm-check`, `calendar-mount`, `qml-mounts`, `e2e-regression`.
- `trellis issue check TRL-129`: 3/4 (calendar-mount fails until impl lands).
- Issue `queue` for Executor.

## Teach

Phase 1 proves dual-target **mount** for a numeric grid; selection as `{ year, month, day }` keeps QML tests from needing `CalendarDate` instances in the bundle.

## 2026-12-25 — executor · impl

- `@internationalized/date` dep; `src/bits/calendar/*` (Root, Grid, Cell, HeadCell, `date-math.js`).
- Export `Calendar` from `src/bits/index.js`; Bits tab sub-tab **Calendar** demo.
- `test/calendar-mount.test.mjs`.

## Teach

`Grid` owns the 6×7 loop so demos stay one-liner (`Calendar.Root` + `Calendar.Grid`); `Cell` stays overridable for future range styling.

## 2026-12-25 — reviewer · PASS

- Spec AC met: compound Calendar, plain-date bridge, Bits demo, no `isQml` branches.
- Keyboard/roving deferred per spec (TRL-130+ backlog).
- REVIEW: PASS on TRL-129.

## Teach

Offscreen QML mount does not exercise Calendar sub-tab; Bits default tab still mounts grid code in bundle. Interactive calendar check is manual or future e2e.