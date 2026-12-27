# `just run` fails with `CopySourceMissing` and leaks Vite on port 7777

## Symptom

1. Running `just run` (alias `jr` → `scripts/stage-dev.sh`) failed inside `hutch run dev` with:
   ```text
   hutch electrobun: required source is missing: .../desktop/dist/index.html
   error: CopySourceMissing
   ```
2. A subsequent `just dev` failed with `Error: Port 7777 is already in use` even though `just run` had already exited.

## Root cause

- **Missing `desktop/dist/` (confirmed):** `desktop/electrobun.config.ts` unconditionally maps `dist/index.html` and `dist/_app` into `views/mainview/`. `desktop/dist/` is gitignored and only created by `pnpm build:desktop`, which `scripts/stage-dev.sh` did not run before calling `hutch run dev`.
- **Leaked Vite grandchild (confirmed from `scripts/stage-dev.sh`, inferred as the cause of the occupied port 7777):** `stage-dev.sh` launched `(cd "$ROOT" && pnpm dev) >>"$DESK_LOG" 2>&1 &` and on exit only ran `kill "$VITE_PID"`, killing the wrapper process while leaving its child `vite dev` process bound to port `7777`.

## Fix

- [scripts/stage-dev.sh](../../scripts/stage-dev.sh):
  - Check for `desktop/dist/index.html` and `desktop/dist/_app` before running `hutch run dev`; if missing, run `pnpm build:desktop` automatically.
  - Replace the single-PID `kill "$VITE_PID"` in `cleanup()` with a recursive `kill_tree` helper (via `pgrep -P`) and launch Vite with `exec pnpm dev` so the full child process tree stops on exit.

## Verification

- `bash -n scripts/stage-dev.sh` — passed.
- `pnpm build:desktop` — generated `desktop/dist/index.html` and `desktop/dist/_app`.
- Not run: launching the native Electrobun window end-to-end (`just run`) and exercising `EXIT`/`INT` cleanup against a live Vite process.

## Lesson

- Scripts that wrap `hutch run dev` must ensure `electrobun.config.ts`'s `build.copy` sources exist even in dev/HMR mode, because Electrobun prepares/copies those paths before the main process falls back to `STAGE_DEV_URL`.
- On macOS/POSIX shells, `kill "$pid"` on a `pnpm dev` subshell orphans the `vite` grandchild; `exec` plus recursive child-PID cleanup prevents port leaks.

