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
# Escape: a human approves a discard with
#           TRELLIS_CONFIRM_DESTRUCTIVE=1 <command>
#         (Trellis itself driving git — lane promote / git sync — is allowed
#          to switch branches on a dirty tree; it is the sanctioned writer.)
#
# Install (a PATH dir that precedes /usr/bin; ~/.local/bin is on this box):
#   ln -sf /path/to/trellis-git-guard.sh ~/.local/bin/git
#
set -u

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

# --- explicit human override / kill switch -----------------------------------
if [ "${TRELLIS_CONFIRM_DESTRUCTIVE:-}" = "1" ] || [ "${TRELLIS_GIT_GUARD_DISABLE:-}" = "1" ]; then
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

block() {
  {
    echo ""
    echo "trellis-git-guard: blocked a destructive git command in a shared Trellis workspace."
    echo ""
    echo "    ${args[*]}"
    echo ""
    echo "Uncommitted working-tree changes here are not recoverable, and other agents"
    echo "share this checkout. The guard refuses commands that discard files:"
    echo "  git checkout -- <path> / git checkout -f,  git restore,  git clean -f,"
    echo "  git reset --hard, and branch switches while the tree is dirty."
    echo ""
    echo "Agents: do NOT retry or route around this. Leave those paths in place and"
    echo "touch only files you created for this task. Sanctioned path: trellis lane promote"
    echo ""
    echo "Humans: to discard on purpose, approve explicitly:"
    echo "  TRELLIS_CONFIRM_DESTRUCTIVE=1 ${args[*]}"
    echo ""
  } >&2
  exit 78
}

case "$sub" in
  checkout)
    has_opt "--" && block                    # path restore: checkout [<tree>] -- <paths>
    force_flag && block                      # forced checkout discards local changes
    if [ "$from_trellis" = 0 ]; then
      # Trellis uses lanes, not git branches: refuse branch creation / reset.
      has_opt "-b" || has_opt "-B" || has_opt "--orphan" || block
      dirty && block                         # switching branches over a dirty tree
    fi
    ;;
  switch)
    has_opt "--discard-changes" && block
    force_flag && block
    if [ "$from_trellis" = 0 ]; then
      has_opt "-c" || has_opt "--create" || has_opt "-C" || has_opt "--force-create" || block
      dirty && block
    fi
    ;;
  restore)
    # only a pure index restore is non-destructive: --staged, no worktree/source
    if ! { has_opt "--staged" || has_opt "-S"; } \
       || has_opt "--worktree" || has_opt "-W" \
       || has_prefix "--source" || has_prefix "-s"; then
      block
    fi
    ;;
  clean)
    if force_flag; then
      has_opt "-n" || has_opt "--dry-run" || block
    fi
    ;;
  reset)
    { has_opt "--hard" || has_opt "--merge"; } && block
    ;;
esac

exec "$real_git" "$@"
