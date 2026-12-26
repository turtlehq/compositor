# ADR 0003: Dual-target surface layout (Web + QML)

**Status:** Accepted  
**Date:** 2026-12-25  
**Related:** [0001](0001-layered-architecture-and-primitive-contract.md), [0002](0002-spread-attribute-integrity.md), `docs/issues/sqml-parity-surface-copy/summary.md`

## Context

Layer 2 **bits** share one Svelte source between **Web** (DOM + CDN Tailwind) and **QML** (`src/tw.js` + `src/layout.js`). Utility class names match, but **display** and **text alignment** behave differently unless authors follow explicit rules.

`docs/plans/tailwind-coverage.md` marks `display` as **partial** on QML. Spread-attribute safety (ADR 0002) does not cover layout semantics.

## Decision

1. **Title / control rows:** Any row with a label and a compact control uses a **flex row** on the container (`flex items-center justify-between gap-*`). Do not place a `flex` (block-level) button beside text in a non-flex parent on Web.

2. **Compact controls** that may sit inline with text use **`inline-flex shrink-0`** (exported as `INLINE_ICON_BUTTON` base in `src/bits/surface-layout.js`). Dialog close is the reference.

3. **Body copy** in `flex-col` surfaces (dialog, toast, popover snippets, portal cards) uses **`text-left w-full` on the `<text>` node** (exported `SURFACE_BODY`). Alignment classes on wrapping `box` elements do not apply on QML.

4. **Fixed-width captions** (e.g. icon grid cells) use **`text-center w-full` on `<text>`** (`SURFACE_CAPTION` base).

5. New bits surfaces import constants from `surface-layout.js` instead of copying strings.

## Alternatives

- **Per-target `{:if platform}` branches:** Rejected; defeats single-tree goal.
- **Global CSS reset making all buttons `inline-flex` on Web:** Rejected; too broad, hides author intent.
- **Propagate `text-left` from parent box to children in `tw.js`:** Rejected; magic, hard to reason about.

## Consequences

- Small indirection (`surface-layout.js`) but one place to update when zinc scale or alignment rules change.
- Node tests can assert QML-bound properties from constant strings without screenshot tests.
- Authors reading ADR 0003 before adding floater snippets avoid repeat of 2026-12-25 dialog regressions.