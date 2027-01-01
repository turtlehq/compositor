# Proposal: bits-ui dates / Calendar wave

**Graph:** TRL-129 (backlog)  
**Parent:** [sqml-parity-bits-api-epic.md](../sqml-parity-bits-api-epic.md)  
**Ref:** [bits-ui dates](https://www.bits-ui.com/docs/dates)

## Problem

No Calendar, DatePicker, or `@internationalized/date` in this repo. Porting shadcn date components requires a full new bits family plus locale-aware grid UI on both renderers.

## In scope (future impl)

- Add dependency `@internationalized/date`
- Calendar / DateField / Range* compound APIs per bits-ui
- QML-friendly day cell grid (flex + text), keyboard roving on dates

## Out of scope for wave 2 spike

Everything above is too large for a timebox.

## Depends on

Stable popover/portal, ref, and focus patterns (TRL-126/127). Slider/command patterns for keyboard.

## Spike?

**No.** Use architect spec + phased mounts (`test:calendar-mount` per sub-part).