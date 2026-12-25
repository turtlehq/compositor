# svelte-qml

Trellis-tracked product repo. Agent context: `.trellis/agents/AGENTS.md` (after `trellis init`).

## Docs spine

- `docs/adr/` — decisions
- `docs/issues/` — issue diaries
- `docs/plans/` — captured plans
- `docs/devlog/` — shipped narrative
- `docs/artifacts/` — design mocks

## Commands

`just install` · `just run` (see root `justfile`).

## Web preview in the VM

With QML on `just dev`, run `just web-vm` on the Mac and `just web-vm-open` to load Chromium on the guest at `http://10.0.2.2:4173/web.html` (Mac dev server via QEMU NAT).

## QML hot reload

`main.qml` polls `dist/rev.txt` by default (`--no-hot-reload` to disable). **Alt+R** forces a remount and shows a short toast.
