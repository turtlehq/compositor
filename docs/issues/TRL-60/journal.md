# TRL-60 journal

## 2027-01-01 — strategist · intake

Proposal queued from human feature request (borderless Settings mode + custom
font support, 4 reference screenshots in session). UI wedge across Qt and web:
Settings UI, theme tokens, persistence, and parity. Labels: `proposal`,
`needs-design` (full Design Studio). Parent TRL-2.

**Look at:** `docs/issues/TRL-60/summary.md` for goals, constraints, and open
design questions handed to Designer.

## 2027-01-01 — strategist · intake (pipeline toggle re-confirmed)

Human re-sent `/tp on`. Session binding already had `pipeline_auto: true`. The
TRL-60 → Designer HANDOFF was re-emitted.

**Trap (observed, root cause not confirmed):** no `last_pipeline_idle_*` or
`last_context_*` keys were written to this session's binding after the first
HANDOFF, and no session binding on this machine has them, so the idle
auto-advance has not been recorded here. If Designer does not pick up TRL-60,
trigger it directly with `/tr-designer` rather than waiting on the hook.

## 2027-01-01 — strategist · intake (agent-ops parity audit, pipeline still paused)

Human paused TRL-60 to check that agent-ops behaves the same across Cursor,
Antigravity, and OpenCode. Findings:

- Cursor: intact. Installer links resolve to the canonical repo.
- Antigravity: every Trellis hook command in `~/.gemini/config/hooks.json`
  pointed at a removed checkout (`~/turtle/worktrees/turtle-vm`), so role
  binding, routing, journal catch-up, and Stop auto-advance all failed on
  launch. Repaired with `packages/agent-ops/install.sh antigravity`.
- OpenCode: the idle auto-advance works live (observed at 17:47Z for this
  session), but the plugin wrote no benchmark row and no record of skipped
  idles. Fixed in turtleos `63408325`; active after the next plugin reload.
  The two earlier TRL-60 HANDOFF replies were skipped for a reason that left
  no record; the new trace will name the branch if it recurs.

TRL-60 stays queued for Designer until the human resumes it.
