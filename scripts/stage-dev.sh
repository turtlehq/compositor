#!/usr/bin/env bash
# Native Stage (Electrobun) against Vite HMR. Used by `just run` and `pnpm desktop`.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VITE_URL="${STAGE_DEV_URL:-http://127.0.0.1:7777/}"
AGENT_LOG_DIR="${STAGE_AGENT_LOG_DIR:-$ROOT/rug}"
VITE_PID=""
STARTED_VITE=0

mkdir -p "$AGENT_LOG_DIR"
export STAGE_AGENT_LOG_DIR="$AGENT_LOG_DIR"
DESK_LOG="$AGENT_LOG_DIR/stage-desk.log"
echo "# stage desk log started $(date -u +%Y-%m-%dT%H:%M:%SZ)" >>"$DESK_LOG"

cleanup() {
	if [[ "$STARTED_VITE" -eq 1 && -n "$VITE_PID" ]]; then
		kill "$VITE_PID" 2>/dev/null || true
		wait "$VITE_PID" 2>/dev/null || true
	fi
}
trap cleanup EXIT INT TERM

if ! command -v hutch >/dev/null 2>&1; then
	echo "Hutch is required for the native desktop wrapper."
	echo "Install: curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh"
	exit 1
fi

vite_up() {
	curl -sf -o /dev/null -m 1 -I "$VITE_URL" 2>/dev/null
}

if vite_up; then
	echo "[stage] Using Vite at $VITE_URL"
else
	echo "[stage] Starting Vite (pnpm dev)…"
	(cd "$ROOT" && pnpm dev) >>"$DESK_LOG" 2>&1 &
	VITE_PID=$!
	STARTED_VITE=1
	for _ in $(seq 1 120); do
		if vite_up; then
			echo "[stage] Vite ready at $VITE_URL"
			break
		fi
		if ! kill -0 "$VITE_PID" 2>/dev/null; then
			echo "[stage] Vite exited before becoming ready"
			exit 1
		fi
		sleep 0.25
	done
	if ! vite_up; then
		echo "[stage] Timed out waiting for $VITE_URL"
		exit 1
	fi
fi

cd "$ROOT/desktop"
export STAGE_DEV_URL="$VITE_URL"
hutch run dev 2>&1 | tee -a "$DESK_LOG"
