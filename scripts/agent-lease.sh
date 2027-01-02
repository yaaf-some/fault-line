#!/usr/bin/env bash
set -euo pipefail
# A polling helper for CLI/cloud clients with gh; native app integrations can
# use the same comments and inspect the bot state directly.
if [[ $# -lt 1 ]]; then echo "Usage: $0 claim|wait|heartbeat|release ISSUE PROVIDER SESSION [LEASE]" >&2; exit 2; fi
action=$1; shift
[[ $# -ge 3 ]] || { echo "Specify ISSUE PROVIDER SESSION" >&2; exit 2; }
issue=$1 provider=$2 session=$3 lease=${4:-}
[[ "$issue" =~ ^[1-9][0-9]*$ && "$provider" =~ ^(codex|claude|copilot|gemini|antigravity|opencode)$ && "$session" =~ ^[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}$ ]] || { echo "Invalid issue, provider or session" >&2; exit 2; }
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
endpoint="repos/$repo/issues/$issue/comments"
case "$action" in
  claim)
    [[ $# -eq 3 ]] || exit 2
    id=$(gh api -X POST "$endpoint" -f "body=/claim $provider $session" --jq .id)
    lease="c$id"
    printf 'Submitted claim: session=%s lease=%s\n' "$session" "$lease" >&2
    ;;
  wait|heartbeat|release)
    [[ "$lease" =~ ^[cp][0-9]+$ ]] || { echo "Invalid lease generation" >&2; exit 2; }
    ;;
  *) echo "Unknown action: $action" >&2; exit 2;;
esac
if [[ "$action" == heartbeat || "$action" == release ]]; then
  gh api -X POST "$endpoint" -f "body=/$action $session $lease" --jq .html_url
  echo "Command submitted, not yet confirmed. Inspect the referee receipt." >&2
  exit 0
fi
# A bounded wait. If Actions is backed up, retry 'wait' with the original lease;
# never issue another claim from the same invocation.
for ((attempt=0; attempt<24; attempt++)); do
  set +e
  result=$(gh api "$endpoint?per_page=100" --paginate --slurp | node -e '
    const fs=require("node:fs");
    const [modulePath,provider,session,lease,actor]=process.argv.slice(1);
    const comments=JSON.parse(fs.readFileSync(0,"utf8")).flat();
    const {readState,fresh}=require(modulePath);
    const {state}=readState(comments);
    if(fresh(state,Date.now())&&state.provider===provider&&state.session===session&&state.lease===lease&&String(state.actorId)===actor){
      console.log(JSON.stringify(state));process.exit(0);
    }
    const receipt=comments.find(c=>c.user?.login==="github-actions[bot]"&&c.user?.type==="Bot"&&c.body.startsWith("<!-- AGENT-COORD-COMMAND:"+lease.slice(1)+" -->\n"));
    if(lease.startsWith("c")&&receipt){console.error(receipt.body);process.exit(2);}
    process.exit(75);
  ' "$root/.github/agent-coordination/referee.cjs" "$provider" "$session" "$lease" "$actor")
  code=$?
  set -e
  if [[ "$code" == 0 ]]; then printf '%s\n' "$result";exit 0; fi
  if [[ "$code" != 75 ]]; then exit "$code"; fi
  sleep 5
done
echo "No confirmed lease yet. Retry wait with session=$session lease=$lease; do not edit." >&2
exit 75
