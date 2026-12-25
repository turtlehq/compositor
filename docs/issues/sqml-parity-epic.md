# Epic: svelte-qml demo playground parity (2026-12-24 audit)

File-tracked wedges (no local `.trellis/`). Run `trellis issue check` from desk only when issues are mirrored on graph.

## Sequence (1-by-1)

| Step | Wedge | Status |
| ---- | ----- | ------ |
| 1 | `sqml-parity-portal` | **Review PASS** (2026-12-24) |
| 2 | `sqml-parity-dropdown` | **Review PASS** (2026-12-24) |
| 3 | `sqml-parity-flex` | **Review PASS** (2026-12-24) |
| 4 | `sqml-parity-controls` | **Review PASS** (2026-12-24) — `docs/issues/sqml-parity-controls/summary.md` |
| 5 | `sqml-parity-scroll` | **Review PASS** (2026-12-24) |

## Slice 5 evidence (scroll)

- `pnpm check` 60/60; `test/scroll-rubber-band.test.mjs` 5/5; e2e regression 1 passed.
- Manual QML: P1 `<scroll>` + Tasks overscroll on `just dev`.

## Slice 4 evidence (controls)

- `pnpm check` 55/55; `test/slider-controls.test.mjs`; lifecycle 4/4; e2e regression 1 passed.
- Manual QML: Bits Volume slider + FX tab still human on `just dev`.

## Slice 3 evidence (flex)

- `pnpm check` 52/52; `test/flex-parity-fixtures.test.mjs`; e2e regression green.
- Spec: `docs/issues/sqml-parity-flex/summary.md`

## Slice 2 evidence (dropdown)

- `pnpm check` 50/50; `pnpm test:e2e` `e2e/bits-dropdown.spec.ts` 1 passed.
- Spec: `docs/issues/sqml-parity-dropdown/summary.md`

## Slice 1 evidence (portal)

- `pnpm check` exit 0; Playwright smoke on `just web` (P1 portal, Bits Dialog).
- Spec: `docs/issues/sqml-parity-portal/summary.md`

## Ship gate (lab)

**Epic sequence complete** (slices 1–5 Review PASS). Automated: `pnpm check` (60), `pnpm test:e2e` (dropdown).

**Human before commit:** QML smoke on `just dev` — P1 portal/scroll, Bits (dropdown, slider, FX), Tasks flex/scroll. Web parity on `just web` if VM port-forward wedge is up.

**Commit scope:** parity impl under `lab/sandbox/svelte-qml/` (renderer, tw, scroll-physics, bits, examples flex fixes, tests, e2e, `docs/issues/sqml-parity-*`). Exclude unrelated dirty paths (peer VM/web forward work).

**Follow-up (not blocking ship):** native Matter scroll adapter (`docs/plans/architecture-roadmap.md` §2.2); portal backdrop z-stack only if still broken.