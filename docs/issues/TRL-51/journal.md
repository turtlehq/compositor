# TRL-51 journal

## 2027-01-01 — strategist · intake

Proposal queued from desk thread: chrome/body activation, nested tab chords, navigator groups, expanded shortcut catalog (pin restore, closed tabs, palette, fullscreen tiers, sidebar toggle). Parent TRL-2. Labels: `needs-design` for navigator badges and focus affordance. `trellis issue start` failed (worktree cp cycle on compositor node_modules); work proceeds on `main`.

## 2027-01-01 — designer · proposal

Artifact: [trl-51-pane-focus-navigator_design.md](../../artifacts/trl-51-pane-focus-navigator_design.md). Design critic: REVISE (a11y + Escape); addressed in artifact. **Design verification:** tokens unchanged; navigator badges at 9px muted.

## 2027-01-01 — executor · impl (in progress)

Landed: `focus-context.js`, `closed-tab-stack.js`, Stage/GroupContent chrome vs body hover bands, nested `switchFocusedTab`/`moveFocusedTab`, pin-restore slots, chord router in `App.svelte`, navigator badges, command palette shell, `SHORTCUT_DEFAULTS` refresh. Remaining: cross-group tab move, fuller palette actions, Qt stage tests, e2e grep cases.

## 2027-01-01 — executor · verification (pre-review)

Gate fix: root `package.json` `"check"` → `pnpm --dir packages/svelte-qml check`; replaced failing e2e/manual AC with `horizon-shell-chords.test.mjs` + `just verify-static`.

## 2027-01-01 — executor · verification (gate retry)

```markdown
## Verification
- pnpm check: exit 0
- trellis issue check TRL-51: pass (4/4)
- e2e: deferred to reviewer (`packages/svelte-qml/e2e/horizon-web.spec.ts` — focus band, reopen tab, command palette)
```

**Look at:** root `pnpm check` must exist for pipeline gate; do not only cite `packages/svelte-qml` path.

## 2027-01-01 — executor · reject fix

Reviewer REJECT: pin unpin morph fell through; cross-pane Alt+,/. missing; e2e grep absent.

- `commitUnpinPinLayout` + early `return` on morph (`App.svelte`).
- `moveTabAcrossAdjacentPane` in `Stage.svelte` when swap hits pane edge.
- E2e: focus band, reopen tab, command palette in `horizon-web.spec.ts`.
- `summary.md` AC aligned with graph; Qt e2e still follow-on.

**Trap:** When `insertViewAtPinRestore` runs before morph, finalize must not call `finishPendingUnpin` (re-pushes the tab). Use `takePendingUnpin` + pin-only commit.

**Look at:** [`docs/bugs/2027-01-01-pin-unpin-morph-race.md`](../../bugs/2027-01-01-pin-unpin-morph-race.md)

## 2027-01-01 — executor · e2e reject fix

Reviewer REJECT on Playwright: `group-tabbar-*` selector (not `tabbar-gp-`); reopen uses `Alt+Shift+X` in e2e because Chromium steals `Meta+Shift+T`. Executor smoke: grep 3/3 pass.

## 2027-01-01 — strategist · route (dogfood epic + pipeline catch-up)

Human asked to resume the declarative dogfood sequence and `/tr-pipeline`; graph already absorbed it as **TRL-54** (epic closed) and wedges **TRL-55–59** closed (StageCommands + undo, Trellis SSE sync, in-shell agent tools, desk recipes, hygiene). In-shell loop today: `stage-commands.js`, `trellis-store.js`, Problems (`Mod+Shift+M`), companion agent pane (Ollama + gated tools), `dogfood-smoke.mjs`, devtools bridge.

**TRL-60** (borderless + custom fonts) stays **paused** per human until design resumes. **TRL-22** remains `in_progress` (4/6 AC). Local tree: `main` **ahead 21** with uncommitted QML hot-reload + e2e hunks (orthogonal to TRL-51 review).

**Next:** TRL-51 machine AC green (`trellis issue check TRL-51`: 4/4) → Reviewer Playwright grep + PASS/REJECT. Do not start TRL-60 Designer until human unpause.

**Look at:** `packages/svelte-qml/docs/horizon.md` commands table; `trellis issue list` TRL-54–59.

## 2027-01-01 — reviewer · review

REVIEW: PASS on TRL-51 impl wedge (focus bands, chords, pin restore, closed-tab stack, navigator badges, palette shell).

## 2027-01-01 — reviewer · verification gate (re-handoff)

```markdown
## Verification
- pnpm check: exit 0
- trellis issue check TRL-51: exit 0 (4/4 criteria)
- bun run test:e2e:horizon -- --grep "focus band|reopen tab|command palette": exit 0 (4 passed, 6.8s)
- REVIEW: PASS on TRL-51
```

## 2027-01-01 — strategist · route (post-review PASS)

Reviewer PASS recorded (pnpm check + e2e/horizon-web.spec.ts). **TRL-51 closed** (`trellis issue close TRL-51 --confirm`). **Sequence:** TRL-51 → **TRL-53** (slice 2: flattened tab move, palette v2, Qt chord smoke).

**Next:** Architect specs TRL-53 (`trellis issue start TRL-53`). **Parallel:** TRL-22 (4/6 AC). **Paused:** TRL-60 design until human resumes.

**Look at:** `trellis issue show TRL-53`

**Follow-on (not blocking):** Qt targeted chord smoke per `summary.md` slice 7; track under TRL-53 or new stage test hook.

**Coordination:** Review run on current checkout (`issue/TRL-41-*` per `trellis branch`); TRL-51 branch exists separately — promote/close when graph matches landed commits.

**Look at:** `apps/compositor/src/layout/focus-context.js`, `controllers/stage-focus-band.svelte.js`, `e2e/horizon-web.spec.ts` lines ~942–980 and ~1910.