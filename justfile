# Spike: Svelte 5 components rendered as Qt Quick items through a custom
# renderer (Svelte's experimental customRenderer). Local default: `just run`
# (devtools + web + QML showcase). VM desktop: `just dev` / `just vm-run`.

vm := "svelte-qml"
ssh := "ssh -F " + env_var("HOME") / ".local/state/vm/ssh_config"
vm_dir := "vm-" + vm + ":svelte-qml/"

# Qt's QML runner: qml6 on Arch, qml in Homebrew's Qt 6.
qml := `command -v qml6 || command -v qml || echo qml6`

# Where Qt finds the plugin that `just glass` builds.
export QML_IMPORT_PATH := justfile_directory() / "dist/native" + if env_var_or_default("QML_IMPORT_PATH", "") == "" { "" } else { ":" + env_var("QML_IMPORT_PATH") }

default:
    @just --list

install:
    pnpm install

build:
    node build.mjs

# Liquid Glass for the `glass` class. Mac only; without CMake or before macOS 26
# the class draws a plain panel.
glass:
    #!/usr/bin/env bash
    set -euo pipefail
    [ "$(uname)" = Darwin ] && command -v cmake ninja >/dev/null || exit 0
    [ -f dist/native-build/build.ninja ] || cmake -S native/glass -B dist/native-build -G Ninja >/dev/null
    cmake --build dist/native-build

# The `glass` class with real panels. Opens a window for a few seconds. Mac only.
test-glass: glass
    APP=test/qml/GlassApp.svelte OUT_DIR=dist/glass node build.mjs
    QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 QT_MAC_DISABLE_FOREGROUND_APPLICATION_TRANSFORM=1 dist/native-build/sqglass-test -input test/qml/tst_glass.qml

# Open the window on this machine (macOS: `brew install qt`).
# `--no-glass` or SVELTE_QML_NO_GLASS=1 draws plain panels, for parity with the browser.
local *args: glass build
    #!/usr/bin/env bash
    set -uo pipefail
    extra=()
    if [[ " {{args}} " == *" --no-glass "* ]] || [[ "${SVELTE_QML_NO_GLASS:-}" == "1" ]]; then
        extra=(-- --no-glass)
    fi
    QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} main.qml "${extra[@]}"

# Hot reload on this machine: live-swap on save, stop when the window closes.
local-dev *args: glass build
    #!/usr/bin/env bash
    set -uo pipefail
    extra=()
    if [[ " {{args}} " == *" --no-glass "* ]] || [[ "${SVELTE_QML_NO_GLASS:-}" == "1" ]]; then
        extra=(-- --no-glass)
    fi
    node build.mjs --watch &
    trap 'kill $! 2>/dev/null' EXIT
    QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} main.qml "${extra[@]}"

# Default local session: devtools hub + inspector window, web preview, main.qml showcase.
# One checkout only — multiple watchers; shares dist/ like local-dev.
# `--no-glass` puts QML and the browser on the same plain panels.
run *args: glass build build-web
    node devtools/run.mjs --web --showcase {{args}}

# Devtools hub + inspector only (same as `pnpm devtools`).
devtools *args:
    node devtools/run.mjs {{args}}

# Web + main.qml parity without devtools (lighter than `run`).
local-dual *args: glass build build-web
    #!/usr/bin/env bash
    set -uo pipefail
    extra=()
    web="http://127.0.0.1:4173/web.html"
    if [[ " {{args}} " == *" --no-glass "* ]] || [[ "${SVELTE_QML_NO_GLASS:-}" == "1" ]]; then
        extra=(-- --no-glass)
        web="${web}?no-glass"
    fi
    node build.mjs --watch &
    pid_qml=$!
    node build.mjs --web --watch --serve &
    pid_web=$!
    cleanup() {
        kill "$pid_qml" "$pid_web" 2>/dev/null || true
        wait "$pid_qml" "$pid_web" 2>/dev/null || true
    }
    trap cleanup EXIT INT TERM
    echo "web preview: ${web}"
    QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} main.qml "${extra[@]}"
    cleanup

# Build the pocket agent for Android and open it on the connected phone.
# Needs Qt for Android 6.12.1 in ~/Qt, NDK 30 and Android platform 37.
android *args:
    #!/usr/bin/env bash
    set -euo pipefail
    export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-/opt/homebrew/share/android-commandlinetools}"
    export JAVA_HOME="${JAVA_HOME:-$(/usr/libexec/java_home -v 21)}"
    ndk=$(ls -d "$ANDROID_SDK_ROOT"/ndk/30.* | tail -1)
    APP=examples/agent/App.svelte OUT_DIR=dist/agent node build.mjs
    ~/Qt/6.12.1/android_arm64_v8a/bin/qt-cmake -S mobile -B dist/android -G Ninja \
        -DQT_HOST_PATH=/opt/homebrew -DANDROID_SDK_ROOT="$ANDROID_SDK_ROOT" -DANDROID_NDK_ROOT="$ndk" -DCMAKE_BUILD_TYPE=Release
    cmake --build dist/android --target apk
    # A throwaway key: fine for your own phone, not for a store.
    key=dist/debug.keystore
    [ -f $key ] || "$JAVA_HOME/bin/keytool" -genkeypair -keystore $key -storepass android -keypass android \
        -alias debug -keyalg RSA -validity 10000 -dname "CN=Android Debug"
    apk=dist/pocketagent.apk
    "$(ls -d "$ANDROID_SDK_ROOT"/build-tools/* | tail -1)/apksigner" sign --ks $key --ks-pass pass:android \
        --out $apk dist/android/android-build/pocketagent.apk
    adb install -r $apk
    adb shell am start -S -n dev.svelteqml.pocketagent/org.qtproject.qt.android.bindings.QtActivity -e args "'{{args}}'"

# Build the pocket agent for iPhone and open it on the connected one.
# Needs Xcode and Qt for iOS 6.12.1 in ~/Qt. A free Apple account is enough, but
# its apps stop opening after 7 days; run this again.
ios *args:
    #!/usr/bin/env bash
    set -euo pipefail
    export DEVELOPER_DIR="${DEVELOPER_DIR:-$(ls -d /Applications/Xcode*.app | head -1)/Contents/Developer}"
    team="${IOS_TEAM:-$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier | sed -nE 's/.*teamID = "?([A-Z0-9]+)"?;/\1/p' | head -1)}"
    id="${IOS_BUNDLE_ID:-dev.svelteqml.pocketagent}"
    phone="${IOS_DEVICE:-$(idevice_id -l | head -1)}"
    APP=examples/agent/App.svelte OUT_DIR=dist/agent node build.mjs
    ~/Qt/6.12.1/ios/bin/qt-cmake -S mobile -B dist/ios -G Xcode -DQT_HOST_PATH=/opt/homebrew -DIOS_BUNDLE_ID="$id" \
        -DCMAKE_XCODE_ATTRIBUTE_DEVELOPMENT_TEAM="$team" -DCMAKE_XCODE_ATTRIBUTE_CODE_SIGN_STYLE=Automatic
    xcodebuild -project dist/ios/PocketAgent.xcodeproj -scheme pocketagent -configuration Release \
        -destination "generic/platform=iOS" -allowProvisioningUpdates -quiet build
    app=$(find dist/ios -path '*Release-iphoneos/pocketagent.app' -maxdepth 4 | head -1)
    if xcrun devicectl device install app --device "$phone" "$app"; then
        xcrun devicectl device process launch --terminate-existing --device "$phone" "$id" {{args}}
    else
        echo "Xcode can't reach the phone; installing over USB instead."
        uvx pymobiledevice3 apps install "$app"
        echo "Installed. Open Pocket agent on the phone."
    fi

# Connect the installed phone app to a turtle-agent server running on this machine.
# USB only: the phone reaches 127.0.0.1:4318 through adb, and pairs with a
# one-time code. Set XDG_STATE_HOME if the server was started with one.
android-connect:
    #!/usr/bin/env bash
    set -euo pipefail
    token=$(cat "${XDG_STATE_HOME:-$HOME/.local/state}/turtle-agent/token")
    code=$(curl -sf -X POST -H @- http://127.0.0.1:4318/api/auth/code <<< "Authorization: Bearer $token" | sed -E 's/.*"code":"([^"]+)".*/\1/')
    adb reverse tcp:4318 tcp:4318
    adb shell am start -S -n dev.svelteqml.pocketagent/org.qtproject.qt.android.bindings.QtActivity -e args "'--pair $code'"

# Touch scrolling, with simulated fingers and no window.
test-touch:
    APP=test/qml/TouchApp.svelte OUT_DIR=dist/touch node build.mjs
    QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 QT_QPA_PLATFORM=offscreen qmltestrunner -input test/qml/tst_touch.qml

# Demo showcase mounts under QV4 (catches spread / mount throws Web tests miss).
test-qml-mounts:
    #!/usr/bin/env bash
    set -euo pipefail
    APP=examples/App.svelte OUT_DIR=dist/mount-app node build.mjs
    APP=examples/Counter.svelte OUT_DIR=dist/mount-counter node build.mjs
    APP=examples/FlexPlayground.svelte OUT_DIR=dist/mount-flex node build.mjs
    APP=examples/Stopwatch.svelte OUT_DIR=dist/mount-stopwatch node build.mjs
    APP=examples/EffectsGrid.svelte OUT_DIR=dist/mount-effects node build.mjs
    APP=examples/Bits.svelte OUT_DIR=dist/mount-bits node build.mjs
    APP=examples/Tasks.svelte OUT_DIR=dist/mount-tasks node build.mjs
    APP=examples/Primitives.svelte OUT_DIR=dist/mount-primitives node build.mjs
    QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 QT_QPA_PLATFORM=offscreen \
        qmltestrunner -input test/qml/tst_demo_mounts.qml

# Pocket agent chat: a scripted conversation in a phone-sized window.
agent *args:
    APP=examples/agent/App.svelte OUT_DIR=dist/agent node build.mjs
    QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} examples/agent/main.qml -- {{args}}

# The same chat in the browser, at /examples/agent/web.html
agent-web:
    APP=examples/agent/App.svelte OUT_DIR=dist/agent PORT=4174 node build.mjs --web --watch --serve

# dashboard-01 dual-renderer demo: Qt window + browser on :4174 with web hot reload.
# `--no-browser` (or SVELTE_QML_NO_BROWSER=1) skips the browser; PORT overrides 4174.
dashboard-01 *args:
    #!/usr/bin/env bash
    set -uo pipefail
    export PORT="${PORT:-4174}"
    export APP=examples/dashboard-01/App.svelte
    export OUT_DIR=dist/dashboard-01
    node build.mjs
    node build.mjs --web --watch --serve &
    pid_web=$!
    cleanup() {
        kill "$pid_web" 2>/dev/null || true
        wait "$pid_web" 2>/dev/null || true
    }
    trap cleanup EXIT INT TERM
    url="http://127.0.0.1:${PORT}/examples/dashboard-01/web.html"
    for _ in {1..50}; do
        curl -sf -o /dev/null "$url" && break
        sleep 0.1
    done
    echo "dashboard-01 web: $url"
    if [[ " {{args}} " != *" --no-browser "* ]] && [[ -z "${SVELTE_QML_NO_BROWSER:-}" ]]; then
        if command -v xdg-open >/dev/null; then
            xdg-open "$url" >/dev/null 2>&1 &
        elif command -v open >/dev/null; then
            open "$url"
        fi
    fi
    QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} examples/dashboard-01/main.qml
    cleanup

# List the examples. `just example bits` opens one; `--web` serves the browser.
examples:
    node scripts/example.mjs --list

# Open one example in Qt with hot reload. `just example` lists names. `--web` serves the browser.
example *args: glass
    node scripts/example.mjs {{args}}

# Horizon flat-layout stage in Qt (panes + resizing, ADR-0012).
horizon *args:
    APP=examples/horizon/App.svelte OUT_DIR=dist/horizon node build.mjs
    QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} examples/horizon/main.qml -- {{args}}

# Live interactive Horizon session: 1440x900 Qt window with 150ms hot-reload, Cmd+Shift+C picker,
# devtools RPC hub (127.0.0.1:4320) so agents can drive tests live on screen, + web preview (:4175).
horizon-dev:
    #!/usr/bin/env bash
    set -uo pipefail
    out="dist/horizon-devtools"
    DEVTOOLS=1 APP=examples/horizon/App.svelte OUT_DIR="$out" node build.mjs
    node -e 'import("./devtools/hub.mjs").then(m => m.createHub({ projectRoot: process.cwd() }).listen(m.hubPort()).then(p => console.log("horizon devtools hub: http://127.0.0.1:" + p)))' &
    pid_hub=$!
    DEVTOOLS=1 APP=examples/horizon/App.svelte OUT_DIR="$out" node build.mjs --watch &
    pid_qml=$!
    APP=examples/horizon/App.svelte OUT_DIR=dist/horizon PORT=4175 node build.mjs --web --watch --serve &
    pid_web=$!
    cleanup() {
        kill "$pid_hub" "$pid_qml" "$pid_web" 2>/dev/null || true
        wait "$pid_hub" "$pid_qml" "$pid_web" 2>/dev/null || true
    }
    trap cleanup EXIT INT TERM
    echo "horizon web preview: http://127.0.0.1:4175/examples/horizon/web.html"
    QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 {{qml}} examples/horizon/main.qml -- --devtools "$out"
    cleanup

# The same Horizon stage in the browser, at /examples/horizon/web.html
horizon-web:
    APP=examples/horizon/App.svelte OUT_DIR=dist/horizon PORT=4175 node build.mjs --web --watch --serve

# Quiet check loop: build + pure Horizon tests; --visual adds QML pixel checks;
# --stage [function...] runs the QML stage suite (optionally filtered);
# --all-js also runs the slow parity suites.
horizon-check *args:
    node scripts/horizon-check.mjs {{args}}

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

# All tests on Linux, in the VM. `just test-vm menus` runs only those; `--repeat=3`, `--from=DIR`.
test-vm *args:
    zx scripts/test-vm.mjs {{args}}

# Headless: mount, click four times, print the item tree after each click.
# (Without a terminal, Qt logs to the journal unless forced to stderr.)
selftest: sync
    {{ssh}} vm-{{vm}} 'cd svelte-qml && LANG=C.UTF-8 QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 QT_QPA_PLATFORM=offscreen timeout 10 qml6 main.qml -- --selftest 2>&1'

# Open the window on the VM's desktop.
vm-run: sync
    {{ssh}} vm-{{vm}} 'cd svelte-qml; pkill -f "^qml6 main.qml"; LANG=C.UTF-8 WAYLAND_DISPLAY=wayland-1 XDG_RUNTIME_DIR=/run/user/$(id -u) QT_QPA_PLATFORM=wayland QT_FORCE_STDERR_LOGGING=1 QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false" QML_XHR_ALLOW_FILE_READ=1 setsid qml6 main.qml >/tmp/svelte-qml.log 2>&1 < /dev/null & echo started'

# Hot reload: launch the window once on the VM, then watch & live-swap on save.
dev: vm-run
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
