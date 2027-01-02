#!/usr/bin/env bash
set -euo pipefail
repo="${1:?usage: bootstrap-agent-labels.sh OWNER/REPO}"
[[ "$repo" == "yaaf-some/fault-line" ]] || { echo "Wrong target repository: $repo" >&2; exit 2; }
# Read once; only create/update labels whose metadata is missing or different.
existing=$(gh label list --repo "$repo" --limit 1000 --json name,color,description)
label() {
  if printf '%s' "$existing" | node -e '
    const [name,color,description]=process.argv.slice(1);
    const labels=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
    const current=labels.find(l=>l.name===name);
    process.exit(current&&current.color.toLowerCase()===color.toLowerCase()&&(current.description||"")===description?0:1);
  ' "$1" "$2" "$3"; then
    return
  fi
  gh label create "$1" --repo "$repo" --color "$2" --description "$3" --force
}
label 'status:ready' '0E8A16' 'Ready for an agent to claim'
label 'status:claimed' 'FBCA04' 'Currently claimed by an active agent'
label 'status:in-review' '1D76DB' 'PR open and ready for review'
label 'status:blocked' 'D93F0B' 'Blocked on dependency or broken main'
label 'status:needs-human' 'B60205' 'Requires human decision or intervention'
label 'status:collision' 'E11D48' 'Duplicate claim or overlapping file edits detected'
label 'status:stale' 'D4C5F9' 'Lease expired; maintainer takeover required'
label 'prio:p0' 'B60205' 'Critical / immediate'
label 'prio:p1' 'FBCA04' 'High priority'
label 'prio:p2' 'C2E0C6' 'Normal priority'
label 'agent:codex' '5319E7' 'Codex provider'
label 'agent:claude' 'D97757' 'Claude provider'
label 'agent:copilot' '000000' 'Copilot provider'
label 'agent:gemini' '4285F4' 'Gemini provider'
label 'agent:antigravity' '34A853' 'Google Antigravity coding agent'
label 'agent:opencode' '7057FF' 'OpenCode provider'
label 'area:engine' 'BFD4F2' 'src/engine/**'
label 'area:ui' 'BFD4F2' 'src/components/**, public/**'
label 'area:run' 'BFD4F2' 'src/run/**'
label 'area:tests' 'BFD4F2' 'tests/**'
label 'area:docs' 'BFD4F2' 'docs/**'
label 'area:ci' 'BFD4F2' 'ci/**, .github/**'
