"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { run, readState, makeLease, stateRecord, LEASE_MS } = require("./referee.cjs");
const BOT = { id: 9000, login: "github-actions[bot]", type: "Bot" };
const shared = { id: 42, login: "warband", type: "User" };
const maintainer = { id: 43, login: "maintainer", type: "User" };
const native = { id: 44, login: "copilot-swe-agent[bot]", type: "Bot" };
const outsider = { id: 45, login: "outsider", type: "User" };
const stamp = new Date(Date.now() - 60_000).toISOString();
const session = (n) => `20270102T100000Z-${n.toString(16).padStart(12, "0")}`;
const commandBody = (path) =>
  "### Goal\n\nTest\n\n### Allowed File Scope\n\n" +
  path +
  "\n\n### Acceptance Criteria\n\nVerified";
function fixture() {
  let next = 1000;
  const issues = new Map(),
    prs = new Map(),
    statuses = new Map(),
    calls = new Map();
  const clone = (o) => structuredClone(o);
  const tick = (k) => calls.set(k, (calls.get(k) || 0) + 1);
  const data = (o) => ({ data: clone(o) });
  function issue(n, path) {
    issues.set(n, {
      number: n,
      state: "open",
      body: commandBody(path),
      labels: [{ name: "status:ready" }, { name: "prio:p2" }],
      thread: [],
    });
  }
  function post(n, body, user = shared, time = stamp, edited = false) {
    const c = {
      id: next++,
      body,
      user: clone(user),
      created_at: time,
      updated_at: edited ? new Date(Date.parse(time) + 2000).toISOString() : time,
      author_association: user === outsider ? "CONTRIBUTOR" : "COLLABORATOR",
    };
    issues.get(n).thread.push(c);
    return c;
  }
  function state(n) {
    return readState(issues.get(n).thread).state;
  }
  function getIssue(n) {
    const i = issues.get(n);
    if (!i) throw Object.assign(Error("Missing issue"), { status: 404 });
    const { thread, ...rest } = i;
    return { ...rest, comments: thread.length };
  }
  const api = {
    issues: {
      get: async ({ issue_number }) => data(getIssue(issue_number)),
      listForRepo: async () => {
        tick("listIssues");
        return data([...issues.keys()].reverse().map(getIssue));
      },
      listComments: async ({ issue_number }) => {
        tick("listComments");
        return data(issues.get(issue_number).thread);
      },
      createComment: async ({ issue_number, body }) => {
        tick("createComment");
        const c = { id: next++, body, user: BOT, created_at: stamp, updated_at: stamp };
        issues.get(issue_number).thread.push(c);
        return data(c);
      },
      updateComment: async ({ comment_id, body }) => {
        tick("updateComment");
        for (const i of issues.values()) {
          const c = i.thread.find((x) => x.id === comment_id);
          if (c) {
            c.body = body;
            return data(c);
          }
        }
        throw Error("missing comment");
      },
      setLabels: async ({ issue_number, labels }) => {
        tick("setLabels");
        issues.get(issue_number).labels = labels.map((name) => ({ name }));
        return data(issues.get(issue_number).labels);
      },
    },
    pulls: {
      list: async () => data([...prs.values()].filter((p) => p.state === "open")),
      get: async ({ pull_number }) => data(prs.get(pull_number)),
      listFiles: async ({ pull_number }) =>
        data(prs.get(pull_number).files.map((filename) => ({ filename }))),
    },
    repos: {
      getCollaboratorPermissionLevel: async ({ username }) => {
        tick("permission");
        return data({
          permission:
            username === maintainer.login
              ? "admin"
              : username === shared.login
                ? "write"
                : "none",
        });
      },
      getCombinedStatusForRef: async ({ ref }) =>
        data({ statuses: statuses.has(ref) ? [statuses.get(ref)] : [] }),
      createCommitStatus: async ({ sha, ...s }) => {
        tick("status");
        statuses.set(sha, s);
        return data(s);
      },
    },
    users: {
      getByUsername: async ({ username }) =>
        username === native.login
          ? data(native)
          : Promise.reject(Object.assign(Error("not found"), { status: 404 })),
    },
  };
  const github = { rest: api, paginate: async (fn, args) => (await fn(args)).data };
  async function sweep(eventName = "schedule", payload = {}, mode = "referee", prNumber) {
    return run({
      github,
      context: { repo: { owner: "test", repo: "fault-line" }, eventName, payload },
      mode,
      prNumber,
    });
  }
  function pr(n, i, files, options = {}) {
    const s = state(i),
      ref =
        options.ref ||
        s.boundBranch ||
        `agent/${s.provider}/issue-${i}-${s.session}-test`;
    const h = options.outcome || "ready-for-review";
    const body =
      "Part of #" +
      i +
      "\n\n<!-- AGENT-HANDOFF -->\n### Agent Handoff\n- **Provider:** " +
      s.provider +
      "\n- **Session:** " +
      s.session +
      "\n- **Lease:** " +
      s.lease +
      "\n- **Issue:** #" +
      i +
      "\n- **Outcome:** " +
      h +
      "\n- **Branch:** " +
      ref +
      "\n\n#### Done\n- verified\n#### Decisions Made\n- none\n#### Files Touched\n- test\n#### Blockers / Next Step\n- None\n<!-- /AGENT-HANDOFF -->";
    const p = {
      number: n,
      id: n + 100000,
      state: "open",
      body,
      user: options.actor || shared,
      head: { ref, sha: `sha-${n}` },
      changed_files: files.length,
      files,
      draft: false,
      created_at: stamp,
    };
    prs.set(n, p);
    issues.set(n, {
      number: n,
      state: "open",
      body,
      labels: [],
      thread: [],
      pull_request: {},
    });
    return p;
  }
  return { issues, prs, statuses, calls, issue, post, state, sweep, pr };
}
test("burst: 120 simultaneous comments, 60 Codex sessions plus five providers, no webhook deliveries", async () => {
  const f = fixture(),
    providers = ["claude", "copilot", "gemini", "antigravity", "opencode"];
  for (let i = 1; i <= 120; i++) {
    f.issue(i, `src/engine/fixture-${i}.ts`);
    f.post(i, `/claim ${i <= 60 ? "codex" : providers[(i - 61) % 4]} ${session(i)}`);
  }
  // Simulates a missed / cancelled Actions event backlog; the scheduled run drains all durable comments.
  await f.sweep();
  assert.equal(
    [...f.issues.keys()].filter((n) => f.state(n)?.phase === "active").length,
    120,
  );
  assert.equal(new Set([...f.issues.keys()].map((n) => f.state(n).session)).size, 120);
  assert.equal(new Set([...f.issues.keys()].map((n) => f.state(n).lease)).size, 120);
  assert.equal(f.calls.get("listComments"), 120);
  assert.equal(f.calls.get("permission"), 1);
  const writes = f.calls.get("createComment");
  await f.sweep();
  assert.equal(f.calls.get("createComment"), writes); // no duplicate receipts or states
});
test("server timestamp and comment ID break same-second contention across providers and same provider", async () => {
  const f = fixture();
  for (let n = 1; n <= 4; n++)
    f.issue(n, n === 4 ? "src/run/disjoint.ts" : "src/engine/**");
  f.post(2, `/claim codex ${session(2)}`); // earliest published globally
  f.post(1, `/claim claude ${session(1)}`);
  f.post(2, `/claim codex ${session(3)}`);
  f.post(3, `/claim gemini ${session(4)}`);
  f.post(4, `/claim codex ${session(2)}`); // malicious/accidental reuse across issue
  await f.sweep();
  assert.equal(f.state(2).session, session(2));
  assert.equal(f.state(1), null);
  assert.equal(f.state(3), null);
  assert.equal(f.state(4), null);
  assert(f.issues.get(4).thread.some((c) => c.body.includes("Session ID already used")));
});
test("edited and unauthorized commands cannot create a lease; genuine same-provider commands replay", async () => {
  const f = fixture();
  for (let i = 1; i <= 3; i++) f.issue(i, `src/run/${i}.ts`);
  f.post(1, `/claim codex ${session(1)}`, shared, stamp, true);
  f.post(2, `/claim claude ${session(2)}`, outsider);
  f.post(3, `/claim codex ${session(3)}`);
  await f.sweep();
  assert.equal(f.state(1), null);
  assert.equal(f.state(2), null);
  assert.equal(f.state(3).phase, "active");
});
test("heartbeat authored before expiry survives missed event; late heartbeat fails", async () => {
  const f = fixture();
  f.issue(1, "src/engine/a.ts");
  f.issue(2, "src/engine/b.ts");
  const started = Date.now() - LEASE_MS - 60_000;
  for (let i = 1; i <= 2; i++) {
    const s = makeLease({
      provider: "codex",
      session: session(i),
      actor: shared,
      lease: `c1${i}`,
      createdAt: new Date(started).toISOString(),
      paths: [`src/engine/${i === 1 ? "a" : "b"}.ts`],
    });
    f.issues.get(i).thread.push({ id: i, body: stateRecord(s), user: BOT });
    f.issues.get(i).labels = [{ name: "status:claimed" }];
  }
  f.post(
    1,
    `/heartbeat ${session(1)} c11`,
    shared,
    new Date(started + LEASE_MS - 30_000).toISOString(),
  );
  f.post(
    2,
    `/heartbeat ${session(2)} c12`,
    shared,
    new Date(started + LEASE_MS + 30_000).toISOString(),
  );
  await f.sweep();
  assert.equal(f.state(1).phase, "active");
  assert.equal(f.state(2).phase, "stale");
});
test("parallel PRs: two same-provider and one mixed provider, detect overlap with actual paths and recover sticky state", async () => {
  const f = fixture();
  for (let i = 1; i <= 3; i++) {
    f.issue(i, `src/engine/${i}.ts`);
    f.post(i, `/claim ${i < 3 ? "codex" : "claude"} ${session(i)}`);
  }
  await f.sweep();
  const p1 = f.pr(101, 1, ["src/engine/1.ts"]);
  const p2 = f.pr(102, 2, ["src/engine/1.ts", "src/engine/2.ts"]);
  const p3 = f.pr(103, 3, ["src/engine/3.ts"]);
  await f.sweep();
  assert.equal(f.statuses.get(p1.head.sha).state, "failure");
  assert.equal(f.statuses.get(p2.head.sha).state, "failure");
  assert.equal(f.statuses.get(p3.head.sha).state, "success");
  assert(f.issues.get(101).labels.some((x) => x.name === "status:collision"));
  p2.files = ["src/engine/2.ts"];
  p2.changed_files = 1;
  p2.head.sha = "sha-102-fixed";
  await f.sweep();
  for (const p of [p1, p2, p3]) assert.equal(f.statuses.get(p.head.sha).state, "success");
  p1.body = p1.body.replace("- verified", "- revised verification");
  await f.sweep();
  assert.equal(
    f.issues
      .get(1)
      .thread.filter((x) => x.body.startsWith("<!-- AGENT-COORD-HANDOFF PR:101 -->"))
      .length,
    1,
  );
  assert(f.issues.get(1).thread.some((x) => x.body.includes("- revised verification")));
  // Missed close event; association in durable lease is reconciled on scheduled sweep.
  p1.state = "closed";
  p1.merged = false;
  await f.sweep();
  assert.equal(f.state(1).phase, "released");
  assert(f.issues.get(1).labels.some((l) => l.name === "status:ready"));
});
test("ordinary PR cannot merge against an active reservation without a PR yet", async () => {
  const f = fixture();
  f.issue(1, "src/engine/a.ts");
  f.post(1, `/claim codex ${session(1)}`);
  await f.sweep();
  const p = {
    number: 120,
    id: 120,
    state: "open",
    head: { ref: "maintenance", sha: "x" },
    user: maintainer,
    body: "Maintenance",
    files: ["src/engine/a.ts"],
    changed_files: 1,
  };
  f.prs.set(120, p);
  f.issues.set(120, {
    number: 120,
    state: "open",
    pull_request: {},
    body: p.body,
    labels: [],
    thread: [],
  });
  await assert.rejects(
    f.sweep("pull_request", { pull_request: p }, "gate", 120),
    /Overlapping reservation/,
  );
});
test("maintainer delegates distinct native branches to two invocations of same provider bot", async () => {
  const f = fixture();
  for (let i = 1; i <= 2; i++) {
    f.issue(i, `src/run/${i}.ts`);
    f.post(i, `/delegate copilot ${session(i)} ${native.login}`, maintainer);
  }
  await f.sweep();
  for (let i = 1; i <= 2; i++) {
    assert.equal(f.state(i).actorId, native.id);
    assert.equal(f.state(i).controllerId, maintainer.id);
    f.post(
      i,
      `/bind ${session(i)} ${f.state(i).lease} copilot/native-task-${i}`,
      maintainer,
      new Date(Date.parse(stamp) + 1000).toISOString(),
    );
  }
  await f.sweep();
  const p1 = f.pr(101, 1, ["src/run/1.ts"], { actor: native }),
    p2 = f.pr(102, 2, ["src/run/2.ts"], { actor: native });
  await f.sweep();
  assert.equal(f.statuses.get(p1.head.sha).state, "success");
  assert.equal(f.statuses.get(p2.head.sha).state, "success");
  assert.notEqual(f.state(1).boundBranch, f.state(2).boundBranch);
});
test("Claude Cloud attribution footer works for claims and heartbeat; extra prose and commands fail closed", async () => {
  const f = fixture();
  const footer = "\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_";
  for (let i = 1; i <= 4; i++) f.issue(i, `src/run/${i}.ts`);
  f.post(1, `/claim claude ${session(1)}${footer}`);
  f.post(2, `/claim claude ${session(2)}\n/release ${session(2)} c1${footer}`);
  f.post(3, `/claim claude ${session(3)}\nUnrecognized prose`);
  f.post(4, `/claim claude ${session(4)}${footer}`, outsider);
  await f.sweep();
  assert.equal(f.state(1).phase, "active");
  for (let i = 2; i <= 4; i++) assert.equal(f.state(i), null);
  const next = new Date(Date.parse(stamp) + 1000).toISOString();
  f.post(1, `/heartbeat ${session(1)} ${f.state(1).lease}${footer}`, shared, next);
  await f.sweep();
  assert.equal(f.state(1).heartbeatAt, next);
});
test("missed native PR event recovers a fallback lease on a scheduled sweep", async () => {
  const f = fixture();
  f.issue(1, "src/run/one.ts");
  const p = {
    number: 101,
    id: 1234,
    state: "open",
    draft: true,
    body: "Closes #1",
    user: shared,
    head: { ref: `agent/claude/issue-1-${session(1)}-test`, sha: "sha-101" },
    files: ["src/run/one.ts"],
    changed_files: 1,
    created_at: stamp,
  };
  f.prs.set(p.number, p);
  f.issues.set(p.number, {
    number: p.number,
    state: "open",
    pull_request: {},
    body: p.body,
    labels: [],
    thread: [],
  });
  await f.sweep();
  assert.equal(f.state(1).provider, "claude");
  assert.equal(f.state(1).lease, "p1234");
  assert(f.issues.get(101).thread.some((c) => c.body.includes("AGENT-COORD-AUTOCLAIM")));
  const count = f.calls.get("createComment");
  await f.sweep();
  assert.equal(f.calls.get("createComment"), count);
});

test("Google Gemini and Antigravity sessions are distinct even under one actor", async () => {
  const f = fixture();
  f.issue(1, "docs/research.md");
  f.issue(2, "src/components/a.ts");
  f.issue(3, "src/components/b.ts");
  f.post(1, `/claim gemini ${session(1)}`);
  f.post(2, `/claim antigravity ${session(2)}`);
  f.post(3, `/claim antigravity ${session(3)}`);
  await f.sweep();
  assert.deepEqual(
    [1, 2, 3].map((n) => f.state(n).provider),
    ["gemini", "antigravity", "antigravity"],
  );
  assert.equal(new Set([1, 2, 3].map((n) => f.state(n).lease)).size, 3);
  const p = f.pr(101, 2, ["src/components/a.ts"]);
  await f.sweep();
  assert.equal(f.statuses.get(p.head.sha).state, "success");
});
test("all six providers have working claim, branch and handoff representations", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { eligibleBranch } = require("./branch-cleanup.cjs");
  const providers = ["codex", "claude", "copilot", "gemini", "antigravity", "opencode"];
  const f = fixture();
  for (let index = 0; index < providers.length; index++) {
    const n = index + 1;
    const provider = providers[index];
    f.issue(n, `docs/test-${n}.md`);
    f.post(n, `/claim ${provider} ${session(n)}`);
    const root = path.resolve(__dirname, "../..");
    for (const file of [
      "scripts/agent-lease.sh",
      "scripts/agent-worktree.sh",
      "scripts/bootstrap-agent-labels.sh",
      ".github/pull_request_template.md",
    ]) {
      assert(
        fs.readFileSync(path.join(root, file), "utf8").includes(provider),
        `${provider} missing from ${file}`,
      );
    }
    assert(eligibleBranch(`agent/${provider}/issue-${n}-${session(n)}-test`));
    assert(eligibleBranch(`${provider}/native-task`));
  }
  await f.sweep();
  for (let n = 1; n <= providers.length; n++) f.pr(100 + n, n, [`docs/test-${n}.md`]);
  await f.sweep();
  for (let n = 1; n <= providers.length; n++)
    assert.equal(f.statuses.get(`sha-${100 + n}`).state, "success");
});
