# Proposal: svelte-qml parity — slice 6 surface copy & inline controls

**Parent:** `docs/issues/sqml-parity-epic.md`  
**Source:** Synthesist cohesion audit (2026-12-25), dialog web/QML drift (title row, body alignment, icon captions)

## Problem (symptoms)

| Symptom | Target |
|--------|--------|
| Dialog close (X) on new line below title | Web |
| Dialog / floater body text looks centered vs left | QML (and inconsistent wrap width) |
| Icon grid labels misaligned under fixed cells | Web (+ long labels on QML) |
| Same `class` string, different line breaking beside compact controls | Web vs QML |

## Why now

Epic slices 1–5 cover portal, dropdown, flex height, controls, scroll. **Compound surface layout** (title rows, body copy, inline dismiss) still relies on ad-hoc classes per demo page. One Svelte tree must obey a **dual-target contract** (CDN Tailwind vs `tw.js` / `layout.js`).

## Ask

1. Shared layout class constants for Layer 2 bits (`src/bits/surface-layout.js`).
2. Wire defaults into `Dialog`, `Dialog.Description`, `toast/Root` default slot, `toast/Title`.
3. Align showcase copy in `Bits.svelte`, `Primitives.svelte` (popover, portal).
4. ADR documenting three rules; node test locking class → QML text alignment.

## Non-goals

- Toast chrome / swipe / motion (peer work).
- Full `display: inline-block` parity on QML.
- New visual design or tokens beyond existing zinc scale.