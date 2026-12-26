# Spike: Svelte 5 components rendered as Qt Quick items through a custom
# renderer (Svelte's experimental customRenderer). Runs in a window on this
# machine (`just local-dev`) or in the vm-svelte-qml VM (`just dev`).

vm := "svelte-qml"
ssh := "ssh -F " + env_var("HOME") / ".local/state/vm/ssh_config"
vm_dir := "vm-" + vm + ":svelte-qml/"

# Qt's QML runner: qml6 on Arch, qml in Homebrew's Qt 6.
qml := `command -v qml6 || command -v qml || echo qml6`

default:
    @just --list

install:
    pnpm install

build:
    node build.mjs

# Open the window on this machine (macOS: `brew install qt`).
local: build
    QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} main.qml

# Hot reload on this machine: live-swap on save, stop when the window closes.
local-dev: build
    #!/usr/bin/env bash
    set -uo pipefail
    node build.mjs --watch &
    trap 'kill $! 2>/dev/null' EXIT
    QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} main.qml

# The selftest below, on this machine and without a window.
local-selftest: build
    QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 QT_QPA_PLATFORM=offscreen {{qml}} main.qml -- --selftest

# Start the VM if it is currently stopped.
ensure-vm:
    vm ls | awk '$1 == "{{vm}}" && $2 == "running" { ok=1 } END { exit !ok }' || vm start {{vm}}

# Copy main.qml and the bundle to the VM.
sync: build ensure-vm
    rsync -a -e "{{ssh}}" main.qml dist {{vm_dir}}

# Run unit & web dev server tests.
test:
    node --test test/*.test.mjs

# CI / pipeline gate: unit tests + native bundle.
check:
    npm run check

# Headless: mount, click four times, print the item tree after each click.
# (Without a terminal, Qt logs to the journal unless forced to stderr.)
selftest: sync
    {{ssh}} vm-{{vm}} 'cd svelte-qml && LANG=C.UTF-8 QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 QT_QPA_PLATFORM=offscreen timeout 10 qml6 main.qml -- --selftest 2>&1'

# Open the window on the VM's desktop.
run: sync
    {{ssh}} vm-{{vm}} 'cd svelte-qml; pkill -f "^qml6 main.qml"; LANG=C.UTF-8 WAYLAND_DISPLAY=wayland-1 XDG_RUNTIME_DIR=/run/user/$(id -u) QT_QPA_PLATFORM=wayland QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 setsid qml6 main.qml >/tmp/svelte-qml.log 2>&1 < /dev/null & echo started'

# Hot reload: launch the window once on the VM, then watch & live-swap on save.
dev: run
    node build.mjs --watch --sync

# Build the same Svelte components for the browser using renderer-web.js.
build-web:
    node build.mjs --web

# Watch & serve the web target preview on localhost with live reload.
web:
    node build.mjs --web --watch --serve

# Same as `web`, but bound on all interfaces so the VM can load http://10.0.2.2:4173/web.html
web-vm:
    SERVE_HOST=0.0.0.0 node build.mjs --web --watch --serve

# Open the web preview in Chromium on the VM (run `just web-vm` on the Mac first).
web-vm-open: ensure-vm
    {{ssh}} vm-{{vm}} 'LANG=C.UTF-8 WAYLAND_DISPLAY=wayland-1 XDG_RUNTIME_DIR=/run/user/$(id -u) setsid google-chrome-stable --new-window http://10.0.2.2:4173/web.html >/tmp/svelte-qml-web.log 2>&1 < /dev/null & echo web-preview-started'
