"use strict";

const { execFileSync } = require("node:child_process");
const { linked, handoff, readState } = require("./referee.cjs");
const retired = require("./retired-branches.json");
const REPO = "yaaf-some/fault-line";

function eligibleBranch(branch) {
  return (
    typeof branch === "string" &&
    /^[a-zA-Z0-9._/-]+$/.test(branch) &&
    !branch.includes("..") &&
    !branch.endsWith(".") &&
    branch.split("/").every((p) => p && !p.startsWith(".") && !p.endsWith(".lock")) &&
    /^(agent|codex|claude|copilot|gemini|antigravity|opencode|feat|fix|chore|infra|drill)\//.test(
      branch,
    )
  );
}

function exactClosedHead(pr, candidate) {
  return (
    pr.state === "closed" &&
    pr.base.ref === "main" &&
    pr.head.repo?.full_name === REPO &&
    pr.head.ref === candidate.branch &&
    pr.head.sha === candidate.sha &&
    /^[a-f0-9]{40,64}$/.test(candidate.sha) &&
    eligibleBranch(candidate.branch)
  );
}

function completedCandidate(pr) {
  const candidate = { branch: pr.head.ref, sha: pr.head.sha, pr: pr.number };
  if (!pr.merged || !exactClosedHead(pr, candidate)) return null;
  const l = linked(pr);
  const h = handoff(pr.body || "");
  // Do not remove branches from partial deliveries or old unlinked PRs
  // automatically. An explicit retirement can preserve those via closed PR refs.
  if (
    !l.issue ||
    !new RegExp(`\\b(?:closes|fixes)\\s+#${l.issue}\\b`, "i").test(pr.body || "") ||
    h?.outcome !== "ready-for-review" ||
    h.issue !== l.issue ||
    h.branch !== candidate.branch
  )
    return null;
  return candidate;
}

function usedByOpenPR(branch, openPRs) {
  return openPRs.some(
    (p) =>
      (p.head.repo?.full_name === REPO && p.head.ref === branch) ||
      (p.base.repo?.full_name === REPO && p.base.ref === branch),
  );
}

function deleteExactRef(
  branch,
  sha,
  remote = `https://github.com/${REPO}.git`,
  cwd = process.cwd(),
) {
  if (!eligibleBranch(branch) || !/^[a-f0-9]{40,64}$/.test(sha))
    throw Error("Invalid ref or expected SHA");
  // Git receive-pack makes the old-SHA comparison and deletion atomic.
  // REST DELETE ref by itself cannot protect against a concurrent push.
  execFileSync(
    "git",
    [
      "-c",
      "credential.helper=",
      "-c",
      "credential.helper=!gh auth git-credential",
      "push",
      "--porcelain",
      `--force-with-lease=refs/heads/${branch}:${sha}`,
      remote,
      `:refs/heads/${branch}`,
    ],
    {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    },
  );
}

async function run({
  github,
  context,
  core,
  remove = deleteExactRef,
  retiredRefs = retired,
}) {
  const R = context.repo;
  if (`${R.owner}/${R.repo}` !== REPO) throw Error("Wrong cleanup repository");
  const candidateId =
    context.payload.pull_request?.number ||
    Number(context.payload.inputs?.merged_pr || 0);
  const P = github.rest.pulls,
    I = github.rest.issues;
  const candidates = [...retiredRefs];
  if (candidateId) {
    const pr = (await P.get({ ...R, pull_number: candidateId })).data;
    const candidate = completedCandidate(pr);
    if (candidate) candidates.push(candidate);
  }
  const openIssues = (
    await github.paginate(I.listForRepo, {
      ...R,
      state: "open",
      per_page: 100,
    })
  ).filter((i) => !i.pull_request && i.comments);
  const reserved = new Set();
  for (const i of openIssues) {
    const comments = await github.paginate(I.listComments, {
      ...R,
      issue_number: i.number,
      per_page: 100,
    });
    const { state } = readState(comments);
    if (
      state &&
      ["active", "blocked", "stale"].includes(state.phase) &&
      state.boundBranch
    )
      reserved.add(state.boundBranch);
  }
  let errors = 0;
  for (const candidate of candidates) {
    const { branch, pr, sha } = candidate;
    if (!eligibleBranch(branch) || !/^[a-f0-9]{40,64}$/.test(sha)) {
      core.warning(`Invalid retirement entry: ${pr}`);
      errors++;
      continue;
    }
    let ref;
    try {
      ref = (await github.rest.repos.getBranch({ ...R, branch })).data;
    } catch (e) {
      if (e.status === 404) continue; // idempotent
      throw e;
    }
    const closed = (await P.get({ ...R, pull_number: pr })).data;
    if (
      ref.protected ||
      ref.commit.sha !== sha ||
      !exactClosedHead(closed, candidate) ||
      reserved.has(branch)
    ) {
      core.info(
        `Preserved ${branch}: protected, moved, active, or no matching closed PR.`,
      );
      continue;
    }
    // Refresh immediately before deleting; the Git lease also rejects moved heads.
    const open = await github.paginate(P.list, { ...R, state: "open", per_page: 100 });
    if (usedByOpenPR(branch, open)) {
      core.info(`Preserved ${branch}: referenced by an open PR.`);
      continue;
    }
    try {
      remove(branch, sha);
      core.info(`Deleted retired branch ${branch} at ${sha} (PR #${pr}).`);
    } catch {
      core.warning(
        `Could not delete ${branch}; exact-SHA Git push refused or failed. No retry.`,
      );
      errors++;
    }
  }
  if (errors)
    core.setFailed(
      `${errors} branch cleanup operation(s) refused or failed; inspect logs.`,
    );
}

module.exports = {
  run,
  eligibleBranch,
  exactClosedHead,
  completedCandidate,
  usedByOpenPR,
  deleteExactRef,
};
