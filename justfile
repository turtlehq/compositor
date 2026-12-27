# turtleOS Stage — the tile-engine library + the compositor host.
#
# `just run` opens the native Electrobun wrapper by default (see docs/adr/0002).
# `just dev` is the browser dev server; the rest are the library gates.

default:
    @just --list

# Open the native Electrobun wrapper with Vite HMR (starts Vite if needed)
run: desktop

desktop:
    "{{justfile_directory()}}/scripts/stage-dev.sh"

# Browser dev server only (Vite, no native window)
dev:
    pnpm dev

# Same as `just run` when Vite is already running
desktop-hmr:
    "{{justfile_directory()}}/scripts/stage-dev.sh"

# Stop a running native wrapper
stop:
    #!/usr/bin/env bash
    pkill -f "turtleOS Stage" 2>/dev/null || true

# SPA build the wrapper bundles (adapter-static → desktop/dist)
build-desktop:
    pnpm build:desktop

# Library gates
check:
    pnpm check

build:
    pnpm build

lint:
    pnpm lint
