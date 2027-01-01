# turtleOS Stage — the tile-engine library + the compositor host.
#
# `just run` opens the Horizon Stage by default: Qt window + browser preview +
# devtools hub (via svelte-qml). `just desktop` keeps the legacy Electrobun
# wrapper (docs/adr/0002); `just dev` is the legacy SvelteKit browser host.

default:
    @just --list

# Open Horizon Stage: Qt window + web preview + devtools hub (svelte-qml)
run *args:
    #!/usr/bin/env bash
    set -euo pipefail
    cd "{{justfile_directory()}}/svelte-qml"
    exec just horizon-dev {{args}}

# Legacy native Electrobun wrapper with Vite HMR (starts Vite if needed)
desktop:
    "{{justfile_directory()}}/scripts/stage-dev.sh"

# Legacy SvelteKit browser dev server only (Vite, no native window)
dev:
    pnpm dev

# Legacy Electrobun wrapper when Vite is already running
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

# Empirical agent ergonomics & static ratchets
agent-metrics *args:
    node scripts/agent-telemetry.mjs {{args}}

verify-static *args:
    cd "{{justfile_directory()}}/svelte-qml" && node scripts/verify-static.mjs {{args}}

horizon-inspect *args:
    cd "{{justfile_directory()}}/svelte-qml" && node scripts/horizon-inspect.mjs {{args}}

impact *args:
    node scripts/horizon-impact.mjs {{args}}
