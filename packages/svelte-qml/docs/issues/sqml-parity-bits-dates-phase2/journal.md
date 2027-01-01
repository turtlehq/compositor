# Journal: bits-ui dates phase 2 (TRL-132)

## 2026-12-25 — architect · spec

- Scoped DatePicker compound + Calendar.Header/month nav + grid arrow keyboard.
- Range/DateField remain out of scope.
- Spec: `summary.md`; graph AC on TRL-132.

## Teach

DatePicker is a thin orchestration layer over existing Calendar + the same floating/presence stack as Popover; duplicating compound files keeps spread contracts per-component without coupling exports.

## 2026-12-25 — executor · impl

- `DatePicker.*` compound; Calendar Header/prev/next; `calendar-move-focus.js`; Bits demo row.
- `test/date-picker-mount.test.mjs`.

## Teach

`onPlaceholderChange` on Calendar.Root syncs month navigation when the grid is hosted inside DatePicker state.

## 2026-12-25 — reviewer · PASS

- DatePicker compound + Calendar header/keyboard per spec; no `isQml` branches.
- REVIEW: PASS on TRL-132.

## Teach

Mount tests still default to Controls tab; Calendar/DatePicker path is bundle-only until manual or future tab-tour AC.