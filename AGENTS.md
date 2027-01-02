# Working on Faultline

## How a change lands

1. Branch from `main`, commit, open a pull request into `main`.
2. Run `npm run check` before opening it.
3. The pipeline runs every check, then merges and releases it. Nothing waits for the owner.
4. A draft is checked but not merged until it is marked ready.

## Rules

- Never ask for, print or store a key, token or password.
- Do not add a dependency without saying why in the pull request.
- A change to behaviour comes with a test that fails without it.
- A mistake that happens twice becomes a lint rule or a test whose message says how to fix it.
- Never weaken a test or a check to get a change through.
- The repository is public. Commit nothing private.

## Repository verification commands

Node version: read .node-version (26). npm run check executes npm run lint, npm run typecheck, and npm run test:unit. Browser prerequisite: npx --no-install playwright install --with-deps chromium. Do not weaken .github/workflows/verify.yml or existing size/browser checks. CI automatically merges passing non-draft PRs only after a fresh coordination gate.

```bash
npm ci --ignore-scripts
npm run check
npm run build
node ci/check-size.mjs
npm run test:acceptance
```

## Agent coordination (all providers)

### Claim, then edit

- Always fetch the latest main instructions, including on resumed native branches. Use `yaafsome-warband` for routine GitHub operations; owner `yaaf-some` only for critical administration. Verify actor before any write; no silent privilege escalation.
- Read the target issue and all comments, particularly the latest referee state and `<!-- AGENT-HANDOFF -->`. An issue needs an explicit goal, acceptance criteria, and Allowed File Scope. Select ready work by priority; labels are views, not the durable lease.
- Run `scripts/agent-session.sh` once for every invocation, including simultaneous invocations of the same provider. The public session ID is UTC timestamp + 12 random hex digits (e.g. `20270102T100000Z-aabbccddeeff`). Never reuse it.
- Comment `/claim <provider> <session>` from the GitHub actor that will open the PR. Providers: codex, claude, copilot, gemini, antigravity, opencode. Wait for the referee confirmation containing the lease generation (cNNN or pNNN). Do not edit if refused. The referee records GitHub server timestamps, actor ID, scope snapshot, and lease generation. The preflight rejects overlapping reservations, including existing PR changed files, and refuses reusing a session on another active issue. No provider-wide lock exists: run any number of separate sessions on disjoint scopes. Gemini is the preferred research/ideas surface; Antigravity is a separate Google implementation provider. Each has independent leases even when sharing a model and GitHub actor. Research agents record sources, decisions and actionable scope suggestions without silently claiming engineering work.
- Work from an account other than the repository owner's. The merge gate rejects an agent pull request that the owner's account opened. A lease belongs to the account that claimed it, so claim with the account that will open the PR. The owner's own pull requests, with no agent branch or linked issue, are not affected.
- Claude Code cloud attribution is accepted only as the exact trailing Markdown footer; use one slash command per comment. REST-only CLI agents do not need GraphQL.
- Durable command comments are ordered by GitHub-created UTC timestamp and comment ID, not workflow arrival order. A scheduled sweep replays unacknowledged commands; edited commands are rejected. An individual command receipt is authoritative; confirmation can be delayed by Actions queuing.
- For CLI agents use `scripts/agent-lease.sh claim ISSUE PROVIDER SESSION` (or `wait ISSUE PROVIDER SESSION LEASE` on timeout), then `scripts/agent-worktree.sh ISSUE PROVIDER SESSION LEASE SLUG`. The latter validates the lease and makes a separate Git worktree from current main via a session-specific temporary ref. Never share a mutable working checkout. Cloud agents already isolated by their provider do not need another worktree.
- Native app identities may be explicitly delegated by a maintainer with `/delegate PROVIDER SESSION GITHUB_LOGIN`. The maintainer controller may heartbeat/release/bind the exact session and generation; the PR author must match the delegated GitHub actor ID. For native branches that the provider names, use `/bind SESSION LEASE PROVIDER/native-branch` before review; the bound exact branch replaces the canonical naming requirement, and the PR must explicitly link the issue. A single native bot may hold many independent sessions. No provider-specific app integration has been assumed. Native agents without repository comment access rely on their designated maintainer controller for lease operations.
- A lease lasts 4 hours. Renew by commenting `/heartbeat <session> <lease>` before expiry (recommended every hour during active work; no background agent daemon required). Use GitHub's clock and keep the original lease generation. Never act for a different session, even if the provider or GitHub account is identical.
- Never start status:claimed, status:in-review, status:blocked, status:needs-human, or status:stale work belonging to another lease. Expired work is not automatically released. A maintainer can take over a blocked/stale lease after closing old PRs using `/takeover <provider> <new-session> <old-lease>`. Read preserved handoffs; do not silently revert decisions. Use `/release <session> <lease>` only after closing linked PRs and preserving partial work. Don't overwrite someone else's branch.
- A PR-based fallback claim exists for a trusted actor with a correctly named branch and ready issue, but does NOT reserve scope before coding. Update the PR with the referee-issued lease before requesting review. The normal path is claim first. Scheduled reconciliation can recover missed PR events.

### Branches, scope, and merge

- Branch from main: `agent/<provider>/issue-<number>-<session>-<short-slug>` (or the exact provider-native branch bound to this lease). Use one branch and one issue per session. Never push directly or force-push main, change another agent's branch, or share one branch between two sessions.
- Put `Part of #<number>` for partial completion or `Closes #<number>` for a completed task in the PR. The branch, issue, session, lease, author, and handoff must agree. Submitting a handoff is not permission to merge.
- Allowed File Scope is one exact repo-relative file or directory ending `/**` per line. No braces, shell patterns, negations or negated exceptions. Actual files and former names of renamed files must be covered. Scope changes require a new approved reservation, not an edit to the issue alone. Record out-of-scope needs in Blockers / Next Step; don't edit those files.
- Never place secrets, credentials, proprietary context or personal data in public issues, PRs, or logs. Public session IDs and lease numbers are coordination identifiers, **not credentials**. Agents sharing one GitHub actor are cooperatively separated, not authenticated as independent security principals. Use separate provider identities for adversarial isolation.
- Do not modify referee, merge gates, workflow permissions, branch protection, security checks, shared root configs, lockfiles, or release machinery unless an authorized issue explicitly allows those paths and the maintainer approves. The referee is metadata-only from trusted main; no code from a PR is executed with its write token.
- Never mark a collision as resolved manually. The referee recomputes overlapping file lists and duplicate parent issues. If the automatic merge job previously failed on a lease/collision and the referee later clears it, rerun the failed merge job instead of bypassing the gate. Fail closed when the issue is blocked or lease is invalid. Branch protection must require the agent-coordination/gate status; a passing status alone cannot guarantee freshness under a concurrent merge, so use a fresh in-lock merge check where supported.

### Branch retirement

- The trusted branch-cleanup workflow retires reviewed exact-SHA branches from the committed manifest and completed coordinated merges only. It checks closed PR metadata, protected refs, active bound leases and open PR head/base references before using a Git deletion with an expected old SHA. Preserve partial handoff branches, research, prototypes and any changed or active refs. Do not delete branches merely because their leases have expired.
- A maintainer may add an explicitly reviewed retired branch and its closed PR/head SHA to the manifest via an authorized scoped PR. Never put main, gh-pages, shots, research, prototypes, or in-progress handoffs on the retirement list.

### Verification and handoff

Run the exact repository checks above and record results. If network/dependencies/access prevent a check, report **Not run (sandbox restriction)**; do not invent passes. Run `node --test .github/agent-coordination/*.test.cjs` when editing coordination, including the 120-session burst, recovery, native bot delegation and cross-provider collision tests.
If ambiguous requirements, broken main, locked shared configs, or missing scope block progress, push partial work on your own branch, set Outcome blocked, and state the exact human decision needed. Keep PRs draft while work is incomplete; do not mark ready with a partial or blocked outcome. Include the following block in the PR body and a status comment if API access exists. The referee mirrors it onto the issue.

### Area labels (coarse navigation; the issue fence is authoritative)

- `area:engine`: src/engine/**
- `area:ui`: src/components/**, public/**
- `area:run`: src/run/**
- `area:tests`: tests/**
- `area:docs`: docs/**
- `area:ci`: ci/**, .github/**

```markdown
<!-- AGENT-HANDOFF -->
### Agent Handoff

- **Provider:** <codex | claude | copilot | gemini | antigravity | opencode>
- **Session:** <YYYYMMDDTHHMMSSZ-12hex>
- **Lease:** <referee-issued cNNN or pNNN>
- **Issue:** #<number>
- **Outcome:** <ready-for-review | partial-handoff | blocked>
- **Branch:** <branch-name>

#### Done

- Concrete changes and verification results; report Not run (sandbox restriction) if applicable.

#### Decisions Made

- Record decisions that must not be silently reverted.

#### Files Touched

- `<path/to/file>`

#### Blockers / Next Step

- None, or exact next action / human decision.
<!-- /AGENT-HANDOFF -->
```
