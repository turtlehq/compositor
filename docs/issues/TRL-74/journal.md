# TRL-74 journal

## 2027-01-01 — strategist · proposal

Human chose turtle-agent dogfooding: make it good at running isolated Trellis lanes before building a generic cross-harness subagent contract. Opened TRL-73 as the program epic and TRL-74 as the headless lane runner v0 proposal, scoped to the turtle-agent package in turtleos and excluding chat UI, terminal surface, QML parity, and promotion. Handed off to architect with TRL-75.

**Trap:** The turtleui tracker holds cross-repo turtle-agent work (TRL-57 precedent), but the turtleos checkout has unrelated dirty files including `packages/turtle-agent/scripts/qml-chat.sh`; a worker must stay inside the package files it owns and never stage other paths.
**Look at:** TRL-73 (program), TRL-74 (proposal scope), `~/repos/turtlehq/turtleos/packages/turtle-agent/server/patchWorker.ts`
