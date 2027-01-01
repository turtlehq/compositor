# turtle-ui — monorepo for @turtle/svelte-qml, @turtle.tech/compositor,
# @turtle/formula-motion, and apps/compositor (Horizon Stage).

default:
    @just --list

# Install all workspace dependencies via Bun
install:
    bun install

# Open Compositor (Horizon Stage): Qt window + web preview + devtools hub
run *args:
    #!/usr/bin/env bash
    set -euo pipefail
    cd "{{justfile_directory()}}/packages/svelte-qml"
    exec just horizon-dev {{args}}

# Plain Qt window for Compositor
compositor *args:
    cd "{{justfile_directory()}}/packages/svelte-qml" && just horizon {{args}}

# Browser-only dev server for Compositor (:4175/apps/compositor/web.html)
compositor-web:
    cd "{{justfile_directory()}}/packages/svelte-qml" && just horizon-web

# Run all workspace unit tests
test:
    bun run test

# Run layout-core smoke tests
test-core:
    bun run test:core

# Run formula-motion unit tests + typecheck
test-formula-motion:
    cd "{{justfile_directory()}}/packages/formula-motion" && bun test && bun run typecheck

# Run svelte-qml unit tests
test-svelte-qml:
    bun run test:svelte-qml

# Run Compositor browser regression checks (Playwright)
[positional-arguments]
test-compositor-web *args:
    #!/usr/bin/env bash
    set -euo pipefail
    cd "{{justfile_directory()}}/packages/svelte-qml"
    exec bunx playwright test --config=playwright.horizon.config.js e2e/horizon-web.spec.ts "$@"

# Compositor check loop (build + pure tests; --stage / --visual / --js)
horizon-check *args:
    cd "{{justfile_directory()}}/packages/svelte-qml" && node scripts/horizon-check.mjs {{args}}

# Fast Compositor loop: pure tests + targeted QML stage test(s)
horizon-fast *args:
    cd "{{justfile_directory()}}/packages/svelte-qml" && node scripts/horizon-check.mjs --js --stage {{args}}

# Static contract & budget ratchets (<2s; pass --with-build for bundle/warning checks)
verify-static *args:
    cd "{{justfile_directory()}}/packages/svelte-qml" && node scripts/verify-static.mjs {{args}}

# Check staged or recent changes for documentation drift (--staged | --base REF | --strict)
doc-check *args:
    node scripts/check-doc-drift.mjs {{args}}

# One-command live Qt + web inspector
horizon-inspect *args:
    cd "{{justfile_directory()}}/packages/svelte-qml" && node scripts/horizon-inspect.mjs {{args}}

# Capture Qt + Web screenshots (default: docs/artifacts/captures/<slug>-{qt,web}.png)
visual-shot slug="latest" out_dir="docs/artifacts/captures":
    #!/usr/bin/env bash
    set -euo pipefail
    out="{{justfile_directory()}}/{{out_dir}}"
    mkdir -p "$out"
    cd "{{justfile_directory()}}/packages/svelte-qml"
    hub_ok=$(node -e "fetch('http://127.0.0.1:' + (process.env.DEVTOOLS_PORT || 4320) + '/').then(()=>console.log('1')).catch(()=>console.log('0'))")
    if [ "$hub_ok" = "1" ]; then
      node scripts/horizon-inspect.mjs shot --out "$out/{{slug}}-qt.png"
      echo "Qt shot: $out/{{slug}}-qt.png"
    else
      echo "visual-shot: devtools hub :4320 not reachable — running headless horizon-check --visual"
      node scripts/horizon-check.mjs --visual
    fi
    node scripts/horizon-inspect.mjs web-probe --shot "$out/{{slug}}-web.png"
    echo "Web shot: $out/{{slug}}-web.png"

# Record Qt + Web MP4/GIF clips (default: docs/artifacts/captures/<slug>-{qt,web}.{mp4,gif})
visual-clip slug="latest" *args:
    cd "{{justfile_directory()}}/packages/svelte-qml" && node scripts/horizon-inspect.mjs record --slug "{{slug}}" {{args}}

# Derived provenance & impact lookup (twins, ADRs, bug lessons, targeted tests)
impact *args:
    node scripts/horizon-impact.mjs {{args}}

# Empirical agent ergonomics metrics
agent-metrics *args:
    node scripts/agent-telemetry.mjs {{args}}

# Svelte compiler diagnostics for Compositor (a11y + compile warnings); --fix-prompt for agent handoff
horizon-diagnostics *args:
    node "{{justfile_directory()}}/scripts/horizon-svelte-diagnostics.mjs" {{args}}
