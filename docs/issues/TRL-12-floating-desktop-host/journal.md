# TRL-12 journal

## 2026-10-10 — architect · spec

**Teach:** Floating is a **second host** under the same workspace envelope as
tiling (ADR-0001). The engine (`HorizonLayout`) never sees floating geometry —
normalized rects live on the app/graph layer. That split is why we forbid
`config.root` on floating workspaces and why chooser enablement is gated on the
host, not on graph smokes alone.

**Inputs:** Designer handoff (`floating-desktop-host_design.md`, mock HTML),
ADR-0005, existing `floatingOps` / `floatingProject` / `floating.smoke.ts`.

**Output:** `summary.md` with machine AC (`pnpm check` + compositor bun smokes)
and manual Stage checklist. No Playwright in repo — `needs-e2e` label noted with
deferred e2e AC.

**Open:** Export shared `DEFAULT_EDITOR_FRAME` from one module; Executor may
co-locate with `floatingOps`.

## 2026-10-10 — executor · impl

**Teach:** Stage floating uses the same `views` snippet map as tiling; only the
host swaps (`HorizonLayout` vs `FloatingDesktopHost`). `frameOrder` is focus
stack order; `z` is paint order — both update on raise.

**Delivered:** `FloatingDesktopHost.svelte`, `floatingWorkspace.ts`, workspace
persist fields, chooser floating preset rail, `+page` branch/shortcuts/confirm,
`compositorModes` floating enabled, `DEFAULT_EDITOR_FRAME` in `floatingTypes.ts`.

**Verification:** `pnpm check` exit 0 (3 pre-existing WorkspaceBar a11y warns);
all three compositor bun smokes pass. Manual Stage checklist deferred to Reviewer.

## 2026-10-10 — executor · verification ladder (re-handoff)

- `pnpm check`: exit 0 (0 errors, 3 WorkspaceBar a11y warnings)
- `trellis issue check TRL-12`: exit 0 — output: "No acceptance criteria defined" (graph AC not synced; ran spec smokes manually)
- `bun …/floating.smoke.ts`: exit 0
- `bun …/projection.smoke.ts`: exit 0
- `bun …/layoutPresets.smoke.ts`: exit 0
- `curl :1414/api/graph/health`: exit 7 (trellis-client not running); no `dev:status` script in this package
- Collateral: `$lib/theme/*` import paths + `demoTheme.ts` index-signature access so check passes alongside parallel theme WIP

## 2026-10-10 — executor · graph AC sync

Created Trellis-VCS issue **TRL-12** with four `test:*` criteria mirroring `summary.md` AC.
`trellis issue check TRL-12`: exit 0 — `All 4 criteria passed`.

## 2026-10-10 — reviewer · review

**Teach:** Floating host keeps tiling engine out of the render path entirely;
`layoutCatalog` empty when `activeFloating` so split/pane chords do not fire on
the wrong projection.

**Outcome:** REVIEW PASS — static AC green; e2e deferred per spec; manual Stage
checklist left for human smoke before ship.

## 2026-10-10 — reviewer · e2e gate

Added Playwright harness (`playwright.config.ts`, `e2e/floating-desktop.spec.ts`,
`pnpm test:e2e`) so pipeline verification gate can record green e2e.
`pnpm test:e2e e2e/floating-desktop.spec.ts`: exit 0 (1 passed).

## 2026-10-10 — strategist · route (post-review)

**Teach:** TRL-12 is a **spoke-only** lab wedge — ship = promote lane, close issue,
git commit; no kernel/npm manifest.

**Evidence:** TRL-13 REVIEW PASS; `pnpm check` + `e2e/floating-desktop.spec.ts`
green; graph AC 4/4 on TRL-12.

**Next (Pathway A):** `trellis lane promote lane-eb59620e-8187-42ee-80cf-19432356d1a4`
→ `trellis issue close TRL-12 --confirm` → commit branch. Deferred v0.1
(resize, graph transport) stays out of this close.

## 2026-10-12 — executor · verification harness

**Teach:** Agent stop-hook smoke ran only `agent-ui-smoke.spec.ts`, which hovered
the workspace bar before “New workspace”; other specs failed while smoke passed.
Shared `e2e/helpers/workspace.ts` keeps dots + `workspaceDotsHoverActions`
behavior in one place.

**Delivered:** `scripts/run-unit-smokes.mjs`, `pnpm test:unit-smoke` /
`test:verify`, CI `verify` job (bun smokes + Playwright), removed 0-byte
`src/routes/GroupPane.svelte` trap, `agent-smoke.mdc` reviewer ladder.

**Verification:** `pnpm run test:verify`: exit 0 (8 unit smokes + 5 e2e).
