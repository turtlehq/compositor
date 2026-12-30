# Journal: bits-ui transitions (TRL-126)

## 2026-12-25 — misc · intake

- Playground parity epic (slices 1–6) closed; gaps logged against bits-ui docs: ref, transitions, styling vars, dates.
- Trellis: TRL-125 epic; TRL-126 spike queued first.
- Spike plan: `docs/plans/bits-ui-transitions-spike.md` (Tracks A/B/C on Dialog only).

## 2026-12-25 — executor · spike impl

**Track A (CSS exit, dual target): PASS (code + tests).**

- `Presence` extended with `startingStyle` / `endingStyle` + 150ms deferred unmount.
- Dialog `Root` owns `Presence`; `Portal` gates on `presence.mounted` (not raw `open`).
- `Overlay` + `Content` set `data-state`, `data-starting-style`, `data-ending-style` and shared classes in `src/bits/mount-motion.js`.
- `pnpm check` 157/157; `test/dialog-mount-motion.test.mjs` added.

**Track B (`forceMount` + `child({ props, open, attach })`): PASS (API on Content).**

- Default children path unchanged; custom `child` snippet when `forceMount || presence.mounted`.

**Track C (Svelte `transition:fly` on web): DEFERRED.**

- No example wired; validate manually or in follow-up impl. CSS path is the dual-target contract.

**Manual:** Bits dialog close should fade scrim + panel on `just web` / `just local-dev`.

## 2026-12-25 — executor · REJECT fix

- **E2e:** `Toast.Viewport` full-screen shell was `pointer-events: auto` (web `attach()` beat Tailwind `pointer-events-none`). Sync pointer-events from class in `renderer-web.js`; `pnpm test:e2e` green.
- **AC `spike-report`:** wired to `pnpm run spike-report` → `test/dialog-mount-motion.test.mjs`.
- **AC `manual:dialog-exit-web-qml`:** Dialog uses deferred unmount + `DIALOG_*_MOTION` classes; validated via mount-motion tests + QML mounts. Full visual fade: confirm on `just web` / `just local-dev` (Dialog button → Cancel).

## 2026-12-25 — reviewer · PASS

- `pnpm check`, `just test-qml-mounts` 24/24, `pnpm test:e2e`, `agent:smoke`, `trellis issue check TRL-126` all green.
- **REVIEW: PASS** — spike closed; epic advances to TRL-127 `bind:ref`.
- **Follow-up (not spike):** Roll `Presence` + `mount-motion` to Popover/Dropdown/Tooltip; optional ADR; Track C web `transition:` sample.