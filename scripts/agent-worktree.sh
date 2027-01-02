#!/usr/bin/env bash
set -euo pipefail
# CLI agents only: separate checkout, canonical branch and validated lease.
if [[ $# -ne 5 ]]; then
  echo "Usage: $0 ISSUE PROVIDER SESSION LEASE SLUG" >&2
  exit 2
fi
issue=$1 provider=$2 session=$3 lease=$4 slug=$5
[[ "$issue" =~ ^[1-9][0-9]*$ &&
   "$provider" =~ ^(codex|claude|copilot|gemini|antigravity|opencode)$ &&
   "$session" =~ ^[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}$ &&
   "$lease" =~ ^[cp][0-9]+$ &&
   "$slug" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "Invalid argument" >&2; exit 2; }
root=$(git rev-parse --show-toplevel)
# Cloud sessions may have REST access but not GraphQL. Honor only the known
# repository after verifying the local origin path (HTTPS, SSH, local proxy).
origin=$(git -C "$root" remote get-url origin)
[[ "$origin" =~ (^|[/:])yaaf-some/fault-line(\.git)?/?$ ]] || {
  echo "Unexpected origin for Faultline: refusing to operate." >&2; exit 2;
}
repo=$(gh api repos/yaaf-some/fault-line --jq .full_name)
[[ "$repo" == "yaaf-some/fault-line" ]] || { echo "Wrong repository: $repo" >&2; exit 2; }
actor=$(gh api user --jq .id)
ref="agent/$provider/issue-$issue-$session-$slug"
# This is a convenience guard, not a security boundary. The server referee is authoritative.
gh api "repos/$repo/issues/$issue/comments?per_page=100" --paginate --slurp | node -e '
  const fs=require("node:fs");
  const [modulePath,provider,session,lease,actor,branch]=process.argv.slice(1);
  const {readState,fresh}=require(modulePath);
  const {state}=readState(JSON.parse(fs.readFileSync(0,"utf8")).flat());
  if(!fresh(state,Date.now())||state.provider!==provider||state.session!==session||state.lease!==lease||String(state.actorId)!==actor||(state.boundBranch&&state.boundBranch!==branch)){
    console.error("No matching confirmed active lease for this actor, session, branch and generation.");process.exit(1);
  }
' "$root/.github/agent-coordination/referee.cjs" "$provider" "$session" "$lease" "$actor" "$ref"
target_parent="$(dirname "$root")/.$(basename "$root").agent-worktrees"
target="$target_parent/$session"
[[ ! -e "$target" ]] || { echo "Existing worktree, refusing to overwrite: $target" >&2; exit 1; }
mkdir -p "$target_parent"
# Git cannot fetch safely while another worktree is half created: it reads every
# worktree HEAD and dies with "bad object worktrees/<session>/HEAD". Take turns.
# mkdir is atomic and, unlike flock, also exists on macOS.
lock="$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)/agent-worktree.lock"
for ((attempt = 0; ; attempt++)); do
  mkdir "$lock" 2>/dev/null && break
  ((attempt < 600)) || {
    echo "Timed out waiting for $lock. If no other session is running, remove it." >&2; exit 1;
  }
  sleep 0.1
done
trap 'rmdir "$lock"' EXIT
# Git itself scans the shared worktree registry during add/fetch; parallel
# registration can expose partially written commondir files. Serialize only
# this short metadata operation, not the agents' work. Portable mkdir lock
# also works on macOS (no flock dependency). Fail closed after 60 seconds.
common=$(git -C "$root" rev-parse --path-format=absolute --git-common-dir)
lock="$common/agent-worktree-create.lock"
acquired=false
for ((attempt=0; attempt<240; attempt++)); do
  if mkdir "$lock" 2>/dev/null; then acquired=true; break; fi
  sleep 0.25
done
[[ "$acquired" == true ]] || { echo "Worktree registry lock unavailable; verify no active creation before manual cleanup." >&2; exit 75; }
trap 'rmdir "$lock"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
[[ ! -e "$target" ]] || { echo "Existing worktree, refusing to overwrite: $target" >&2; exit 1; }

# Each session fetches into a private temporary ref: neither FETCH_HEAD nor a
# shared checkout is the source of truth when several local agents start together.
base_ref="refs/agent-bases/$session"
git -C "$root" fetch --no-tags --no-write-fetch-head origin "refs/heads/main:$base_ref"
base_sha=$(git -C "$root" rev-parse "$base_ref^{commit}")
git -C "$root" worktree add --no-track -b "$ref" "$target" "$base_sha"
git -C "$root" update-ref -d "$base_ref" "$base_sha"
printf 'Worktree: %s\nBranch: %s\nSession: %s\nLease: %s\n' "$target" "$ref" "$session" "$lease"
