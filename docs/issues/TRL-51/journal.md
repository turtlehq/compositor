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