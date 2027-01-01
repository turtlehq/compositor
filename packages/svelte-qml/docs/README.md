# Docs

Scaffolding for this repository. **Active work** lives in Trellis-VCS (`trellis issue active`, `trellis issue list`); these folders hold durable artifacts.

| Path | Purpose |
| ---- | ------- |
| `docs/adr/` | Architecture decision records |
| `docs/issues/` | Long-form issue journals (`trellis issue doc TRL-N`) |
| `docs/plans/` | Captured IDE plans (`trellis plan capture`) |
| `docs/devlog/` | Shipped narrative and milestones |
| `docs/artifacts/` | Design deliverables (`*_design.md`, mocks) |
| [`docs/horizon.md`](horizon.md) | Horizon Stage map: file ownership, live commands, generated core, tests, contracts |
| [`docs/motion.md`](motion.md) | Motion guide: when things move, how fast, and what differs in Qt (draft) |
| [`docs/testing.md`](testing.md) | Test commands, QML mount matrix, spread-attribute integrity |
| `rug/` | Scratch scripts and captures (gitignored) |

**Spread / bits mount safety:** [ADR-0002](adr/0002-spread-attribute-integrity.md) · [plan](plans/spread-attribute-integrity.md) · [devlog 2026-12-25](devlog/2026-12-25-spread-attribute-integrity.md).

See Cursor rule `trellis-documentation` and repo `.trellis/agents/AGENTS.md` when Trellis is initialized.
