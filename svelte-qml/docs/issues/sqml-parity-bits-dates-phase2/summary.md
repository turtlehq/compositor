# Spec: bits-ui dates phase 2 — DatePicker + calendar keyboard (TRL-132)

**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md) · **TRL-125**  
**Depends on:** TRL-129 (Calendar grid), TRL-126–128 (popover portal / motion / ref)

## Problem

Phase 1 mounts a bare month grid. shadcn **DatePicker** blocks need a **popover trigger + floating calendar**, month navigation, and **arrow-key day focus**. TRL-129 deferred these.

## Scope (TRL-132 only)

### DatePicker compound (bits-ui subset)

| Part | Responsibility |
| ---- | ---------------- |
| `DatePicker.Root` | `open` + `value` `$bindable`; `onOpenChange`, `onValueChange`; owns shared calendar state |
| `DatePicker.Trigger` | Button showing formatted selection or placeholder; `child` snippet + spread/attach pattern consistent with `Popover.Trigger` |
| `DatePicker.Portal` | Gates on presence (same 150ms contract as Popover) |
| `DatePicker.Content` | Floating surface (`resolveFloating` / anchor from trigger); contains nested `Calendar.Root` bound to Root `value` + `placeholder` |

Selecting a day in the grid **sets value**, **closes** popover (default `closeOnSelect = true` prop on Root).

### Calendar additions (extend TRL-129)

| Part | Responsibility |
| ---- | ---------------- |
| `Calendar.Header` | Month title + `Calendar.PrevButton` / `Calendar.NextButton` adjusting `placeholder` month |
| `Calendar.PrevButton` / `Calendar.NextButton` | Call `date-math` `addMonths(placeholder, ±1)` via context `setPlaceholder` |
| Grid keyboard | Arrow keys move focus across the 42-cell grid; Enter/Space selects focused day (click path unchanged) |

**`date-math.js`:** add `addMonths({ year, month }, delta)`, `formatPlain(date, style)` for trigger label (`en-US` short numeric is enough).

**Showcase:** Bits **Calendar** tab adds **DatePicker** row (popover pick) while keeping inline grid OR replace inline with picker only if demo stays clear.

## Out of scope

- `DateField` text segment input, `DateRangePicker`, range calendar, locale picker, timezone
- `bind:ref` on DatePicker parts (follow-up; not blocking popover pick)
- New Playwright spec file (regression `e2e/bits-dropdown.spec.ts` must stay green)

## Decisions

1. **Reuse popover behaviors:** DatePicker owns its own compound (not alias `Popover.Root`) but copies Presence + floating + portal gate patterns from `popover/*` (no cross-import of Popover.Root).
2. **Plain dates only** on Root `value` / `placeholder` (same bridge as TRL-129).
3. **Keyboard:** implement `calendar-move-focus.js` (direction → next/previous cell in 6×7 grid, skip unavailable); wire from `Cell` focus + `Grid` `onkeydown` delegation; no `isQml` branches.
4. **Mount matrix:** Bits tab must still pass `just test-qml-mounts` (default tab ok; bundle includes picker).

## Acceptance criteria

| ID | Criterion |
| ---- | ----------- |
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:date-picker-mount` | `node --test test/date-picker-mount.test.mjs` — DatePicker parts exist; `addMonths` shifts month; keyboard helper moves within grid |
| `test:calendar-mount` | existing `test/calendar-mount.test.mjs` still passes |
| `test:qml-mounts` | `just test-qml-mounts` — 24/24+ |
| `test:e2e-regression` | `pnpm test:e2e` |

## Implementation notes (Executor)

| Area | Files |
| ---- | ----- |
| DatePicker | **New** `src/bits/date-picker/` (`Root`, `Trigger`, `Portal`, `Content`, `index.js`) |
| Calendar | **Extend** `calendar/context.svelte.js` (`setPlaceholder`), `Header.svelte`, `PrevButton.svelte`, `NextButton.svelte`, `Grid.svelte` / `Cell.svelte` keyboard |
| Math | **Extend** `calendar/date-math.js`, **New** `calendar/calendar-move-focus.js` |
| Export | `src/bits/index.js` → `export * as DatePicker from './date-picker/index.js'` |
| Demo | `examples/Bits.svelte` — DatePicker demo |
| Tests | **New** `test/date-picker-mount.test.mjs` |

## Verification ladder

`pnpm check` → `test/date-picker-mount.test.mjs` → `test/calendar-mount.test.mjs` → `just test-qml-mounts` → `pnpm test:e2e`.