# Musing: Svelte → OpenTUI (terminal target)

**Status:** Backlog musing — not scheduled, no AC, not on the wave-2 bits epic.  
**Graph:** TRL-462 (backlog; re-numbered from Mac-local TRL-135)  
**Captured:** 2026-12-25  
**Related:** [product-direction.md](product-direction.md) (QML-first), custom renderer + `#platform` in [phase-1b-bits-foundation.md](phase-1b-bits-foundation.md)

## Question

Could we add **TUI support**: write terminal UIs in the same Svelte components (or the same primitive vocabulary) and host them on **OpenTUI**?

## Why it might fit

- The repo is already shaped as **Svelte 5 custom renderer + `#platform`**, not a single DOM implementation. A terminal host is another renderer (`renderer-tui.js`, `platform-tui.js`) and a cell-based layout pass, same idea as QML vs web.
- **Agent / devtools** narratives want editor + preview + terminal panes ([devtools-as-builder.md](devtools-as-builder.md)). A TUI target could serve SSH, CI, or a side pane without a second UI framework.
- **Low-GPU** smoke: mount and keyboard logic without Qt.

## Why it fights the current story

- Public direction leads with **QML native** and browser parity; TUI is a fourth surface with different styling and input (no Tailwind/`tw.js`, no portals, no pointer floating UI).
- **bits-ui** layers (dialog, popover, calendar, etc.) assume boxes in pixels; most do not port cleanly. Value is likely **Layer 0 primitives + thin shells**, not shadcn blocks on the terminal.

## Technical sketch (if we ever spike)

| Piece | Note |
| ----- | ---- |
| OpenTUI | **Host runtime** (input loop, damage, widgets). Svelte renderer maps `<box>` / `<text>` / `<button>` into it; we do not "write OpenTUI apps" in a second syntax. |
| Layout | New pass: grid of cells, not `layout.js` flex in px. |
| Style | Semantic tokens / ANSI attrs; **not** Tailwind parity. |
| `#platform` | `getRect` → cell bounds; focus roving reuse from bits behaviors where possible. |
| Build | esbuild condition e.g. `svelte-custom-renderer` + `tui`; entry `main-tui.js`. |

## Spike bar (promote off backlog)

Timebox ~1 session. Promote only if all are true:

1. `Counter` or a 2×2 grid runs in-process with OpenTUI without event-loop fights.
2. Save → rebuild → acceptable reload (or explicit "no HMR" documented).
3. One forcing app named (agent log pane, issue list, devtools REPL).

Deliverables: short ADR scope, `just run-tui` (or flag), explicit **non-goals** (no bits parity matrix, no `tw.js` on TUI).

## Non-goals (unless scope changes)

- Dual-target parity tests mirroring web/QML ladders.
- Porting floating menus, dialogs, or calendar bits to the terminal.
- Claiming "full OpenTUI API in Svelte" on day one.

## Decision

**Stay on backlog** until QML + web + agent rewrite fronts clear, or a concrete app demands terminal UI. Revisit when considering a **Trellis spike issue** (feasibility only, no impl epic).