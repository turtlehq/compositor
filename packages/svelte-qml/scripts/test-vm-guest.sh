#!/usr/bin/env bash
# The half of `just test-vm` that runs in the VM.
# test-vm-guest.sh DIR DEPS REPEAT [NAME...]: DIR is a copy of the project, removed at the end.
set -uo pipefail
cd "$HOME"
run=$(basename "$1") work=$HOME/$1

# The VM's own desktop keeps its processors busy, so the tests run in a group that goes
# first. Stopping the group also stops all that they started.
if [ -z "${IN_GROUP:-}" ]; then
	export IN_GROUP=1 XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
	unit=qmltests-$run
	# Only ever this run's own folder.
	trap 'systemctl --user stop "$unit" 2>/dev/null; case $work in "$HOME"/svelte-qml-tests/runs/?*) rm -rf -- "$work" ;; esac' EXIT
	trap 'exit 130' INT TERM HUP
	systemctl --user set-property --runtime qmltests.slice CPUWeight=10000
	systemd-run --user --quiet --collect --wait --pipe --unit="$unit" --slice=qmltests.slice \
		--setenv=IN_GROUP=1 bash "$work/scripts/test-vm-guest.sh" "$@" &
	wait $!
	exit $?
fi

deps=$HOME/svelte-qml-tests/deps/$2 repeat=$3
shift 3
# The Mac's Node. With the VM's Node 26, Playwright stops halfway through unpacking its browser.
export MISE_NODE_VERSION=24.13.1
export PATH=/usr/lib/qt6/bin:$HOME/.local/share/mise/shims:$PATH LANG=C.UTF-8
mise where node >/dev/null 2>&1 || mise install node >/dev/null 2>&1
export QT_QPA_PLATFORM=offscreen QT_FORCE_STDERR_LOGGING=1 QML_XHR_ALLOW_FILE_READ=1
export QT_LOGGING_RULES="qt.qml.usedbeforedeclared=false"
unset WAYLAND_DISPLAY DISPLAY
logs=$HOME/svelte-qml-tests/logs/$run
mkdir -p "$logs"

missing=()
for tool in node pnpm just qml6 qmltestrunner flock; do command -v $tool >/dev/null || missing+=($tool); done
if ((${#missing[@]})); then echo "test-vm: not in the VM: ${missing[*]}"; exit 2; fi

exec 9>"$HOME/svelte-qml-tests/lock"
flock -n 9 || { echo "test-vm: waiting for another run to finish"; flock 9; }

if [ ! -d "$deps/node_modules" ]; then
	echo "test-vm: installing packages"
	rm -rf -- "${deps:?}.new"; mkdir -p "$deps.new"
	cp "$work"/package.json "$work"/pnpm-lock.yaml "$deps.new"/
	(cd "$deps.new" && pnpm install --frozen-lockfile) >"$logs/install" 2>&1 || { tail -20 "$logs/install"; exit 2; }
	mv "$deps.new" "$deps"
fi
ln -s "$deps/node_modules" "$work/node_modules"
cd "$work" || exit 2
# Playwright's own browser: the VM's Chrome starts with the desktop's flags and extensions.
pnpm exec playwright install --only-shell chromium >"$logs/browser-install" 2>&1 || { tail -5 "$logs/browser-install"; exit 2; }
[ "$repeat" = 0 ] && { echo "test-vm: ready"; exit 0; }

failed=0
# step NAME COMMAND...: only what failed is shown.
step() {
	local name=$1 start=$SECONDS; shift
	if timeout 1200 "$@" >"$logs/$name" 2>&1 9>&-; then
		echo "ok    $name ($((SECONDS - start)) s)  $(summary "$logs/$name")"
	else
		failed=1
		echo "FAIL  $name ($((SECONDS - start)) s)  $(summary "$logs/$name")"
		grep -E "^\s*✖ |FAIL!|^ +(Actual|Expected|Loc:)|[0-9]+\) e2e/|Error:|error:" "$logs/$name" | grep -v "✖ failing tests" | awk '!seen[$0]++' | cut -c1-240 | head -40
	fi
}
summary() {
	grep -oE "^ℹ (pass|fail|skipped) [0-9]+|^Totals: .*blacklisted|^ +[0-9]+ (passed|failed|flaky)" "$1" | sed 's/^ℹ //; s/^ *//' | paste -sd ',' | sed 's/,/, /g'
}
web() { pnpm exec playwright test "$@" --reporter=line --workers=2; }
export -f web

for ((i = 1; i <= repeat; i++)); do
	((repeat > 1)) && echo "run $i of $repeat"
	if (($#)); then
		units=() specs=()
		for name; do
			[ -f "test/$name.test.mjs" ] && units+=("test/$name.test.mjs")
			[ -f "e2e/$name.spec.ts" ] && specs+=("e2e/$name.spec.ts")
			[ -f "test/$name.test.mjs" ] || [ -f "e2e/$name.spec.ts" ] || { echo "test-vm: there is no test named $name"; failed=1; }
		done
		((${#units[@]})) && step unit node --test --test-concurrency=2 "${units[@]}"
		((${#specs[@]})) && step browser bash -c 'web "$@"' _ "${specs[@]}"
	else
		step unit node --test --test-concurrency=3 test/*.test.mjs
		step mounts just test-qml-mounts
		step touch just test-touch
		step selftest just local-selftest
		step browser bash -c 'web'
	fi
done
echo "Full output, in the VM: ${logs/#$HOME/\~}"
exit $failed
