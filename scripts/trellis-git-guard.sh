#!/usr/bin/env bash
#
# trellis-git-guard — PATH shim that refuses working-tree-clobbering git
# commands inside Trellis-owned workspaces (any tree with .trellis/config.json).
#
# Why: in a shared checkout (lanes.worktreeBind=false) `git checkout -- <path>`,
# `git restore`, `git clean -f`, `git reset --hard`, forced checkout, and branch
# switches on a dirty tree discard other agents' uncommitted work, which is not
# recoverable. Mirrors the harness-level rule in trellis-node/src/vcs/authority.ts
# (GIT_MUTATION_PATTERN) but for tools that bypass the harness (Antigravity et al).
#
# Scope:  no-op outside Trellis workspaces.
# Escape: a human approves a discard with (one command only; do not export):
#           TRELLIS_CONFIRM_DESTRUCTIVE=1 \
#           TRELLIS_CONFIRM_DESTRUCTIVE_REASON='why' \
#           <command>
#         (Trellis itself driving git — lane promote / git sync — is allowed
#          to switch branches on a dirty tree; it is the sanctioned writer.)
#
# Install (a PATH dir that precedes /usr/bin; ~/.local/bin is on this box):
#   ln -sf /path/to/trellis-git-guard.sh ~/.local/bin/git
#
set -u

DESTRUCTIVE_REASON_ENV='TRELLIS_CONFIRM_DESTRUCTIVE_REASON'
APPROVAL_LOG="${TRELLIS_DESTRUCTIVE_LOG:-$HOME/.trellis/destructive-approvals.log}"

# --- locate the real git, skipping this shim's own directory -----------------
self_dir="$(cd -- "$(dirname -- "$0")" && pwd -P 2>/dev/null)" || self_dir=""
real_git=""
_old_ifs="$IFS"; IFS=':'
for _d in $PATH; do
  [ -n "$_d" ] || continue
  _cand="$_d/git"
  if [ -x "$_cand" ]; then
    _cand_dir="$(cd -- "$_d" 2>/dev/null && pwd -P)"
    if [ "$_cand_dir" != "$self_dir" ]; then real_git="$_cand"; break; fi
  fi
done
IFS="$_old_ifs"
[ -n "$real_git" ] || real_git="/usr/bin/git"

if [ "${TRELLIS_GIT_GUARD_DISABLE:-}" = "1" ]; then
  exec "$real_git" "$@"
fi

# --- parse global options: target dir + subcommand ---------------------------
args=("$@")
n=${#args[@]}
i=0
target_dir="$PWD"
sub=""
while [ "$i" -lt "$n" ]; do
  a="${args[$i]}"
  case "$a" in
    -C) i=$((i+1)); [ "$i" -lt "$n" ] && target_dir="${args[$i]}"; i=$((i+1)); continue ;;
    -C*) target_dir="${a#-C}"; i=$((i+1)); continue ;;
    -c) i=$((i+2)); continue ;;
    --git-dir=*|--work-tree=*|--namespace=*|--exec-path=*|--bare|--no-pager|--paginate|--literal-pathspecs|--no-replace-objects|--no-optional-locks) i=$((i+1)); continue ;;
    -*) i=$((i+1)); continue ;;
    *) sub="$a"; break ;;
  esac
done
[ -n "$sub" ] || exec "$real_git" "$@"
subopts=("${args[@]:$((i+1))}")

target_dir="$(cd -- "$target_dir" 2>/dev/null && pwd -P)" || target_dir="$PWD"

# --- enforce only inside a Trellis-owned tree --------------------------------
_dir="$target_dir"
while :; do
  if [ -f "$_dir/.trellis/config.json" ]; then break; fi
  _parent="$(dirname -- "$_dir")"
  [ "$_parent" = "$_dir" ] && exec "$real_git" "$@"
  _dir="$_parent"
done

# Trellis is the sanctioned writer (lane promote / git sync): allow it to create
# or switch branches (git-sync.ts runs `checkout <branch>` / `checkout -B <branch>`).
# Match only the CLI entrypoint so a repo path containing "trellis" cannot spoof it.
from_trellis=0
_parent_cmd="$(ps -o command= -p "${PPID:-0}" 2>/dev/null || true)"
case "$_parent_cmd" in
  *trellis.mjs*|*src/cli/index.ts*|*bin/trellis*) from_trellis=1 ;;
esac

# --- helpers -----------------------------------------------------------------
has_opt() { _x=''; for _x in "${subopts[@]}"; do [ "$_x" = "$1" ] && return 0; done; return 1; }
has_prefix() { _x=''; for _x in "${subopts[@]}"; do case "$_x" in $1) return 0 ;; esac; done; return 1; }
dirty() { [ -n "$("$real_git" -C "$target_dir" status --porcelain 2>/dev/null)" ]; }
force_flag() {
  _x=''
  for _x in "${subopts[@]}"; do
    case "$_x" in
      --force) return 0 ;;
      --) return 1 ;;
      --*) ;;
      -*) case "$_x" in *f*) return 0 ;; esac ;;
    esac
  done
  return 1
}

block_kind=""
block_paths=()

paths_after_double_dash() {
  block_paths=()
  local seen=0 p
  for p in "${subopts[@]}"; do
    if [ "$p" = "--" ]; then seen=1; continue; fi
    [ "$seen" = 1 ] && block_paths+=("$p")
  done
}

restore_pathspecs() {
  block_paths=()
  local p
  for p in "${subopts[@]}"; do
    case "$p" in
      -*) continue ;;
      --) break ;;
      *) block_paths+=("$p") ;;
    esac
  done
}

kind_label() {
  case "$1" in
    path-restore) echo 'Discard uncommitted edits on listed paths (revert working tree).' ;;
    forced-checkout) echo 'Forced checkout: discard local changes to tracked files.' ;;
    branch-create) echo 'Refusing git branch creation in a Trellis workspace (lanes, not git branches).' ;;
    dirty-checkout) echo 'Checkout/switch with a dirty tree: uncommitted changes may be overwritten or stranded.' ;;
    restore-worktree) echo 'git restore: reset working tree (and maybe index) for pathspecs.' ;;
    clean-force) echo 'git clean -f: delete untracked files from the working tree.' ;;
    reset-hard) echo 'git reset --hard/--merge: discard staged and unstaged tracked changes.' ;;
    switch-discard) echo 'git switch with --discard-changes or --force.' ;;
    *) echo 'Destructive git operation in a shared checkout.' ;;
  esac
}

preview_discard() {
  local out
  if [ "${#block_paths[@]}" -gt 0 ]; then
    out="$("$real_git" -C "$target_dir" diff --stat -- "${block_paths[@]}" 2>/dev/null)" || true
  else
    out="$("$real_git" -C "$target_dir" diff --stat 2>/dev/null)" || true
  fi
  if [ -n "$out" ]; then
    echo "$out" | head -24
    local lines
    lines="$(printf '%s\n' "$out" | wc -l | tr -d ' ')"
    [ "${lines:-0}" -gt 24 ] && echo "  … (truncated; run git diff --stat yourself)"
  else
    echo "  (no diff vs HEAD for these paths; changes may be untracked only)"
  fi
}

preview_status() {
  "$real_git" -C "$target_dir" status -s 2>/dev/null | head -30 || true
}

append_approval_log() {
  local kind="$1"
  mkdir -p "$(dirname -- "$APPROVAL_LOG")" 2>/dev/null || return 0
  {
    printf '%s\t%s\t%s\t%s\t%s\n' \
      "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
      "$kind" \
      "${TRELLIS_CONFIRM_DESTRUCTIVE_REASON:-}" \
      "$target_dir" \
      "${args[*]}"
  } >>"$APPROVAL_LOG" 2>/dev/null || true
}

emit_human_override() {
  local kind="$1"
  {
    echo ""
    echo "trellis-git-guard: human override (destructive git approved)"
    echo "  effect: $(kind_label "$kind")"
    echo "  repo:   $target_dir"
    echo "  command: ${args[*]}"
    if [ "${#block_paths[@]}" -gt 0 ]; then
      echo "  paths:"
      local p
      for p in "${block_paths[@]}"; do echo "    - $p"; done
    fi
    if [ -n "${TRELLIS_CONFIRM_DESTRUCTIVE_REASON:-}" ]; then
      echo "  reason: ${TRELLIS_CONFIRM_DESTRUCTIVE_REASON}"
    else
      echo "  reason: (unset — set ${DESTRUCTIVE_REASON_ENV}='…' for an audit trail)"
    fi
    echo ""
  } >&2
  append_approval_log "$kind"
}

block() {
  local kind="${1:-unknown}"
  {
    echo ""
    echo "trellis-git-guard: blocked a destructive git command in a shared Trellis workspace."
    echo ""
    echo "  kind:    $kind"
    echo "  effect:  $(kind_label "$kind")"
    echo "  repo:    $target_dir"
    echo "  command: ${args[*]}"
    if [ "${#block_paths[@]}" -gt 0 ]; then
      echo "  paths:"
      local p
      for p in "${block_paths[@]}"; do echo "    - $p"; done
    fi
    echo ""
    case "$kind" in
      dirty-checkout|branch-create)
        echo "Dirty / in-flight working tree (preview):"
        preview_status | sed 's/^/    /'
        ;;
      clean-force)
        echo "Would remove (dry-run):"
        "$real_git" -C "$target_dir" clean -ndf "${block_paths[@]}" 2>/dev/null | sed 's/^/    /' | head -20 || true
        ;;
      *)
        echo "Uncommitted changes you would lose (diff --stat preview):"
        preview_discard | sed 's/^/    /'
        ;;
    esac
    echo ""
    echo "Other agents share this checkout; discards are not recoverable from Trellis."
    echo "Agents: do NOT retry or route around this. Sanctioned path: trellis lane promote"
    echo ""
    echo "Humans: discard on purpose (one shot; do not export the env):"
    echo "  TRELLIS_CONFIRM_DESTRUCTIVE=1 ${DESTRUCTIVE_REASON_ENV}='why you need this' ${args[*]}"
    echo ""
  } >&2
  exit 78
}

maybe_block() {
  local kind="$1"
  if [ "${TRELLIS_CONFIRM_DESTRUCTIVE:-}" = "1" ]; then
    emit_human_override "$kind"
    exec "$real_git" "$@"
  fi
  block "$kind"
}

case "$sub" in
  checkout)
    if has_opt "--"; then
      paths_after_double_dash
      maybe_block path-restore
    fi
    if force_flag; then
      block_paths=()
      maybe_block forced-checkout
    fi
    if [ "$from_trellis" = 0 ]; then
      if has_opt "-b" || has_opt "-B" || has_opt "--orphan"; then
        block_paths=()
        maybe_block branch-create
      fi
      if dirty; then
        block_paths=()
        maybe_block dirty-checkout
      fi
    fi
    ;;
  switch)
    if has_opt "--discard-changes"; then
      block_paths=()
      maybe_block switch-discard
    fi
    if force_flag; then
      block_paths=()
      maybe_block switch-discard
    fi
    if [ "$from_trellis" = 0 ]; then
      if has_opt "-c" || has_opt "--create" || has_opt "-C" || has_opt "--force-create"; then
        block_paths=()
        maybe_block branch-create
      fi
      if dirty; then
        block_paths=()
        maybe_block dirty-checkout
      fi
    fi
    ;;
  restore)
    if ! { has_opt "--staged" || has_opt "-S"; } \
       || has_opt "--worktree" || has_opt "-W" \
       || has_prefix "--source" || has_prefix "-s"; then
      restore_pathspecs
      maybe_block restore-worktree
    fi
    ;;
  clean)
    if force_flag; then
      if has_opt "-n" || has_opt "--dry-run"; then
        :
      else
        restore_pathspecs
        maybe_block clean-force
      fi
    fi
    ;;
  reset)
    if has_opt "--hard" || has_opt "--merge"; then
      block_paths=()
      maybe_block reset-hard
    fi
    ;;
esac

exec "$real_git" "$@"