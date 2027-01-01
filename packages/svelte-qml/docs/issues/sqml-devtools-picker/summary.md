# Spec: devtools element picker — builder stage 1 (TRL-134)

**Proposal:** [proposal.md](proposal.md)  
**Plan:** [devtools-as-builder.md](../../plans/devtools-as-builder.md) (stage 1)

## Problem

Devtools can `tree` / `inspect` / `highlight` by id, but humans cannot point at "this button." Agents lack a stable **selection** when the user says "make this wider."

## Scope (TRL-134)

Implement proposal **slices 1–3** as one wedge (no `src/` renderer changes).

| Slice | Deliverable |
| ----- | ----------- |
| 1 Pick | `devtools/agent/pick.js`: overlay **beside** stage (not inside app tree), Cmd+Shift+C / Ctrl+Shift+C, hover outline (reuse highlight helpers), click selects, card (tag, size, classes, written-at / used-at), Up parent, Escape clear/off |
| 2 Agent | Hub stores selection JSON; `connection.js` pushes selection updates; MCP tool **`selected`** (read-only, `null` + hint when empty); ids compatible with `inspect` / `click` / `screenshot`; reload rebind via existing `was` / `describeNew` or clear with reason |
| 3 Editor | Hub opens `cursor://file/<path>:<line>:<column>` for card links (project-root guard); setting hook for alternate editor URL scheme optional stub |

## Hit testing (must match proposal)

- Deepest visible element at point; skip hidden, zero-size, clipped-out, devtools chrome.
- Portal stacks: walk tree / z-order, not naive `childAt` only; fall through empty full-window containers.
- Picking on consumes clicks (app count unchanged on select); picking off restores normal input.

## Out of scope

- Multi-select, in-app edit, tree sidebar, prompt box, web/browser target, `local-dev` window picker.
- Changes under `src/bits/**` or `examples/**` (bundle must stay byte-identical vs pre-wedge `dist/app.mjs`).

## Decisions

1. **Overlay placement:** sibling to stage in `main.qml` / agent shell, per Qt hover table in proposal.
2. **Card position:** corner farthest from selection bbox (proposal open question 1).
3. **Keys while selected:** Up/Escape handled in pick layer until next app click (proposal open question 2).
4. **Tests:** unit/hub tests only; real-window manual AC noted for reviewer (offscreen mount tests insufficient for overlay hover).

## Acceptance criteria

| ID | Criterion |
| ---- | ----------- |
| `test:pnpm-check` | `pnpm check` exits 0 |
| `test:devtools-picker` | `node --test test/devtools-picker.test.mjs` — selection store, `selected` MCP schema, pick mode toggles without throwing |
| `test:devtools-regression` | existing `test/devtools.test.mjs` + `test/devtools-mcp.test.mjs` pass (via `pnpm check`) |
| `test:bundle-unchanged` | `node build.mjs` twice; `dist/app.mjs` SHA-256 unchanged from wedge baseline (no `src/` edits in this issue) |

## Implementation notes (Executor)

| Area | Files |
| ---- | ----- |
| Pick | **New** `devtools/agent/pick.js`; wire from `devtools/agent/main.js` |
| Shared | **Extend** `devtools/agent/commands.js` (export `boxOf`, source/usedAt helpers shared with highlight) |
| Hub | **Extend** `devtools/hub.mjs` — `selection`, notify endpoint or piggyback on `seen`, `openInEditor(path,line,col)` |
| Agent I/O | **Extend** `devtools/agent/connection.js` |
| MCP | **Extend** `devtools/mcp.mjs` — `selected` tool |
| Shell | **Extend** `devtools/main.qml` — title reflects pick mode |
| Tests | **New** `test/devtools-picker.test.mjs` |

## Verification ladder

`pnpm check` → `test/devtools-picker.test.mjs` → manual real window (reviewer): Counter increment not fired when picking on; dialog backdrop selectable.