# Spec: bits-ui dates wave — Calendar slice (TRL-129)

**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md) · **TRL-125**  
**Proposal:** [proposal.md](proposal.md)  
**Depends on:** TRL-126–128 (portal, ref, popover styling)

## Problem

shadcn date blocks need **Calendar** + `@internationalized/date`. This repo has no date bits; porting the full family (DateField, Range, DatePicker popover) in one wedge is too large.

## Scope (TRL-129 only)

**Phase 1 — mountable Calendar grid** (bits-ui subset):

| Part | Responsibility |
| ---- | ---------------- |
| `Calendar.Root` | `value` (`$bindable` `CalendarDate`-like plain `{ year, month, day }` or `import { CalendarDate }`), `placeholder` month, `onValueChange` |
| `Calendar.Grid` | Renders 7-column flex grid of weeks for visible month |
| `Calendar.Cell` | Day number, `data-selected`, `data-disabled`, `data-outside-month`, `role="gridcell"` |
| `Calendar.HeadCell` | Weekday header label |

**Dependency:** add `@internationalized/date` (calendar arithmetic only in `calendar/date-math.js` wrapper).

**Showcase:** Bits or Primitives adds a **Calendar** demo section (single month, click selects day, no popover yet).

## Out of scope (follow-up TRL-130+ or backlog)

- `DateField`, `DateRangePicker`, Range calendar, DatePicker inside Popover
- Locale picker, timezone, min/max disabled rules beyond simple `isDateUnavailable` callback stub
- Full bits-ui export surface parity

## Decisions

1. **Plain object bridge:** Store selection as serializable `{ year, month, day }` on Root; convert to/from `CalendarDate` inside `date-math.js` so QML/Web share logic without shipping class instances across renderer boundaries in tests.
2. **Grid layout:** flex + `w-*` / `text` cells (no HTML `<table>`); `RovingFocus` optional stub (arrow keys) **nice-to-have** — if timeboxed, document manual AC and defer keyboard to TRL-130.
3. **Mount matrix:** new QML mount entry or Bits tab must include Calendar demo without breaking `just test-qml-mounts`.
4. **No `if (isQml)`** in calendar parts.

## Acceptance criteria

| ID | Criterion |
| ---- | ----------- |
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:calendar-mount` | `node --test test/calendar-mount.test.mjs` — `date-math` month grid length 42; `Calendar.Root`/`Grid`/`Cell` sources exist; package lists `@internationalized/date` |
| `test:qml-mounts` | `just test-qml-mounts` — 24/24 (or higher if matrix grows) |
| `test:e2e-regression` | `pnpm test:e2e` |

## Implementation notes (Executor)

| Area | Files |
| ---- | ----- |
| Dep | `package.json` — `@internationalized/date` |
| Calendar | **New** `src/bits/calendar/` (`Root`, `Grid`, `Cell`, `HeadCell`, `index.js`) |
| Math | **New** `src/bits/calendar/date-math.js` |
| Export | `src/bits/index.js` — `export * as Calendar from './calendar/index.js'` |
| Demo | `examples/Bits.svelte` (or `Primitives.svelte`) — minimal month grid |
| Tests | **New** `test/calendar-mount.test.mjs` |

**Sketch (`date-math.js`):**

```js
import { CalendarDate, getLocalTimeZone, today } from '@internationalized/date';
export function buildMonthGrid(anchor, weekStartsOn = 0) { /* 42 cells */ }
```

## Verification ladder

`pnpm install` (if new dep) → `pnpm check` → `test/calendar-mount.test.mjs` → `just test-qml-mounts` → `pnpm test:e2e`.