# Bug reports

One file per fixed bug, so agents can learn from each other's mistakes. **Skim this table before debugging; add to it with every bug fix.**

| Date       | Bug                                                                     | Lesson                                                           |
| ---------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 2026-12-27 | [Command palette freezes on open](2026-12-27-command-palette-freeze.md) | `Command`'s `value` is the highlighted item, not the search text |
| 2026-12-27 | [Host and menu splits skip `panesIn`](2026-12-27-host-split-skips-panes-in.md) | Drive reflow from solved-rect diffs; host `setConfig()` never called the drop/close animator |
| 2026-12-27 | [`just run` fails with `CopySourceMissing` and leaks Vite](2026-12-27-stage-dev-missing-dist-and-vite-leak.md) | Electrobun copies `desktop/dist/` even in HMR mode; `kill` on `pnpm dev` orphans `vite` |

## Writing one

Name it `YYYY-MM-DD-short-slug.md` and add a row above. Cover:

- **Symptom**: what the user saw
- **Root cause**: mark what was confirmed and what was inferred
- **Fix**: files changed
- **Verification**: what was run, and what was not
- **Lesson**: how to avoid or spot it next time, including wrong turns
