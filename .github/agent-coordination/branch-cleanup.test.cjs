"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  run,
  eligibleBranch,
  completedCandidate,
  deleteExactRef,
} = require("./branch-cleanup.cjs");
const repo = { full_name: "yaaf-some/fault-line" };
const sha = "abc123".padEnd(40, "0");
const head = { repo, ref: "fix/retired", sha };
const pr = {
  number: 10,
  state: "closed",
  merged: true,
  head,
  base: { repo, ref: "main" },
  body: "",
};
const candidate = { branch: head.ref, sha, pr: pr.number };
test("durable branches and malformed refs are never cleanup candidates", () => {
  for (const branch of [
    "main",
    "gh-pages",
    "shots",
    "docs/research",
    "design/sketches",
    "prototype/test",
    "fix/../main",
    "fix/a.lock",
    "fix/.hidden",
  ]) {
    assert(!eligibleBranch(branch));
  }
  assert(eligibleBranch("agent/claude/issue-1-20270102T100000Z-aabbccddeeff-task"));
  assert(eligibleBranch("fix/retired"));
});
test("automatic deletion requires a completed merged PR, not merely a closed branch", () => {
  const ref = "agent/claude/issue-1-20270102T100000Z-aabbccddeeff-task";
  const body = `Closes #1
<!-- AGENT-HANDOFF -->
### Agent Handoff
- **Provider:** claude
- **Session:** 20270102T100000Z-aabbccddeeff
- **Lease:** c123
- **Issue:** #1
- **Outcome:** ready-for-review
- **Branch:** ${ref}
#### Done
- verified
#### Decisions Made
- none
#### Files Touched
- test
#### Blockers / Next Step
- None
<!-- /AGENT-HANDOFF -->`;
  const good = { ...pr, head: { ...head, ref }, body };
  assert.equal(completedCandidate(good).branch, ref);
  assert.equal(completedCandidate({ ...good, merged: false }), null);
  assert.equal(
    completedCandidate({ ...good, body: body.replace("Closes", "Part of") }),
    null,
  );
  assert.equal(
    completedCandidate({
      ...good,
      body: body.replace("ready-for-review", "partial-handoff"),
    }),
    null,
  );
  assert.equal(completedCandidate(pr), null);
});
test("retire only matching closed PR heads; skip moved, protected, open PR references and missing branches", async () => {
  const removed = [];
  const core = {
    info() {},
    warning() {},
    setFailed() {
      assert.fail("cleanup failed");
    },
  };
  const context = { repo: { owner: "yaaf-some", repo: "fault-line" }, payload: {} };
  const variants = [
    { n: 1, branch: "fix/matching" },
    { n: 2, branch: "fix/moved", moved: true },
    { n: 3, branch: "fix/protected", protected: true },
    { n: 4, branch: "fix/open-base", used: true },
    { n: 5, branch: "fix/missing", missing: true },
    { n: 6, branch: "fix/unclosed", closed: false },
  ];
  const find = (branch) => variants.find((v) => v.branch === branch);
  const open = [
    { head: { repo, ref: "feat/some" }, base: { repo, ref: "fix/open-base" } },
  ];
  const data = (x) => ({ data: x });
  const github = {
    rest: {
      repos: {
        getBranch: async ({ branch }) => {
          const v = find(branch);
          if (v.missing) throw Object.assign(Error("missing"), { status: 404 });
          return data({
            protected: !!v.protected,
            commit: { sha: v.moved ? "def".padEnd(40, "0") : sha },
          });
        },
      },
      pulls: {
        get: async ({ pull_number }) => {
          const v = variants.find((x) => x.n === pull_number);
          return data({
            ...pr,
            number: v.n,
            state: v.closed === false ? "open" : "closed",
            head: { ...head, ref: v.branch },
          });
        },
        list: async () => data(open),
      },
      issues: { listForRepo: async () => data([]) },
    },
    paginate: async (fn, args) => (await fn(args)).data,
  };
  await run({
    github,
    context,
    core,
    retiredRefs: variants.map((v) => ({ ...candidate, branch: v.branch, pr: v.n })),
    remove: (branch, expected) => removed.push([branch, expected]),
  });
  assert.deepEqual(removed, [["fix/matching", sha]]);
});
test("real Git lease preserves a concurrently moved branch; deletes only exact head", () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "faultline-retire-"));
  const local = path.join(tmp, "local"),
    bare = path.join(tmp, "remote.git");
  const git = (...args) =>
    execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  const from = (...args) => git("-C", local, ...args);
  try {
    git("init", "-q", "-b", "main", local);
    from(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "--allow-empty",
      "-qm",
      "first",
    );
    const before = from("rev-parse", "HEAD");
    git("init", "-q", "--bare", bare);
    from("push", bare, "HEAD:refs/heads/fix/retired");
    from(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "--allow-empty",
      "-qm",
      "second",
    );
    const after = from("rev-parse", "HEAD");
    from("push", bare, "HEAD:refs/heads/fix/retired");
    assert.throws(() => deleteExactRef("fix/retired", before, bare, local));
    assert.equal(git("--git-dir", bare, "rev-parse", "refs/heads/fix/retired"), after);
    deleteExactRef("fix/retired", after, bare, local);
    assert.throws(() =>
      git("--git-dir", bare, "rev-parse", "--verify", "refs/heads/fix/retired"),
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
});
