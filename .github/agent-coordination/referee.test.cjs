"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  scope,
  covers,
  overlaps,
  linked,
  handoff,
  readState,
  fresh,
  makeLease,
  ownership,
  filePaths,
  violations,
  stateRecord,
  LEASE_MS,
} = require("./referee.cjs");
const actor = { id: 42, login: "warband" };
const t = Date.parse("2027-01-02T10:00:00Z");
const session = "20270102T100000Z-aabbccddeeff",
  other = "20270102T100000Z-001122334455";
const s = makeLease({
  provider: "codex",
  session,
  actor,
  lease: "c123",
  createdAt: new Date(t).toISOString(),
  paths: ["src/engine/**"],
});
const body =
  "### Goal\n\nFix a regression\n\n### Allowed File Scope\n\nsrc/engine/**\n\n### Acceptance Criteria\n\nPass tests";
const i = { number: 7, state: "open", body, labels: [{ name: "status:claimed" }] };
const branch = `agent/codex/issue-7-${session}-regression`;
function pr(
  number = 10,
  b = branch,
  lease = "c123",
  outcome = "ready-for-review",
  ses = session,
) {
  return {
    number,
    user: actor,
    head: { ref: b, sha: "abc" },
    body:
      "Part of #7\n\n<!-- AGENT-HANDOFF -->\n### Agent Handoff\n- **Provider:** codex\n- **Session:** " +
      ses +
      "\n- **Lease:** " +
      lease +
      "\n- **Issue:** #7\n- **Outcome:** " +
      outcome +
      "\n- **Branch:** " +
      b +
      "\n\n#### Done\n- done\n#### Decisions Made\n- none\n#### Files Touched\n- src/engine/a.ts\n#### Blockers / Next Step\n- None\n<!-- /AGENT-HANDOFF -->",
  };
}
const check = (p = pr(), v = {}) =>
  violations({
    pr: p,
    s,
    issue: i,
    files: ["src/engine/a.ts"],
    others: [],
    now: t + 10,
    ...v,
  });
test("exact scope and prefix semantics", () => {
  assert.deepEqual(scope(body), ["src/engine/**"]);
  assert(covers("src/engine/**", "src/engine/a.ts"));
  assert(!covers("src/engine/**", "src/engineered/a.ts"));
  assert(overlaps("src/**", "src/engine/**"));
  assert(!overlaps("src/ui/**", "src/engine/**"));
});
test("invalid/glob injection/traversal fail closed", () => {
  for (const path of ["../src/**", "src/*", "/src/**", "src//a", "src/./a", "src/a;rm"])
    assert.throws(() => scope(body.replace("src/engine/**", path)));
});
test("same provider, same actor, different timestamp session cannot operate lease", () => {
  const p = pr(11, branch.replace(session, other), "c123", "ready-for-review", other);
  assert(!ownership(s, p, handoff(p.body)));
  assert(check(p).some((x) => x.includes("does not match")));
});
test("generation fence rejects stale sessions even after a fresh same-session lease", () => {
  assert(check(pr(10, branch, "c122")).some((x) => x.includes("does not match")));
});
test("expiry uses server timestamp", () => {
  assert(fresh(s, t + LEASE_MS - 1));
  assert(!fresh(s, t + LEASE_MS));
  assert(check(pr(), { now: t + LEASE_MS }).some((x) => x.includes("No valid")));
});
test("valid PR passes", () => assert.deepEqual(check(), []));
test("scope drift and rename former path are rejected", () => {
  assert(
    check(pr(), { issue: { ...i, body: body.replace("src/engine/**", "src/**") } }).some(
      (x) => x.includes("scope changed"),
    ),
  );
  const files = filePaths([
    { filename: "src/engine/a.ts", previous_filename: "infra/db.ts" },
  ]);
  assert(check(pr(), { files }).some((x) => x.includes("infra/db.ts")));
});
test("duplicate PR, including same provider, and overlapping files", () => {
  const p = pr(11);
  const errs = check(pr(), { others: [{ pr: p, files: ["src/engine/a.ts"] }] });
  assert(errs.some((x) => x.includes("Duplicate issue claim")));
  assert(errs.some((x) => x.includes("Overlapping PR")));
});
test("unlinked PR overlapping agent branch fails", () => {
  const p = { number: 12, head: { ref: "ordinary" }, body: "" };
  assert(
    check(p, { others: [{ pr: pr(), files: ["src/engine/a.ts"] }] }).some((x) =>
      x.includes("Overlapping PR"),
    ),
  );
});
test("ambiguous issue cannot proceed", () =>
  assert.equal(linked({ ...pr(), body: `${pr().body}\nFixes #8` }).issue, null));
test("partial handoff and blocked label cannot merge", () => {
  assert(
    check(pr(10, branch, "c123", "partial-handoff")).some((x) =>
      x.includes("ready-for-review"),
    ),
  );
  assert(
    check(pr(), { issue: { ...i, labels: [{ name: "status:needs-human" }] } }).some((x) =>
      x.includes("blocked"),
    ),
  );
});
test("forged state ignored; duplicate or broken bot state fails closed", () => {
  assert.equal(
    readState([{ user: { login: "attacker", type: "User" }, body: stateRecord(s) }])
      .state,
    null,
  );
  const rec = {
    user: { login: "github-actions[bot]", type: "Bot" },
    body: stateRecord(s),
  };
  assert.deepEqual(readState([rec]).state, s);
  assert.throws(() => readState([rec, rec]));
});
test("handoff with duplicate blocks rejected", () =>
  assert.equal(handoff(pr().body + pr().body), null));
test("different actor cannot use public session or generation", () =>
  assert(
    check({ ...pr(), user: { id: 55, login: "someone" } }).some((x) =>
      x.includes("does not match"),
    ),
  ));

test("mocked referee command lifecycle: two same-provider sessions, heartbeat and release", async () => {
  const { run } = require("./referee.cjs");
  const bot = { login: "github-actions[bot]", type: "Bot" };
  const issue = {
    number: 7,
    body,
    state: "open",
    labels: [{ name: "status:ready" }, { name: "prio:p2" }],
  };
  const cs = [];
  let counter = 1000;
  const rest = {
    issues: {
      get: async () => ({ data: issue }),
      listComments: async () => ({ data: cs }),
      listForRepo: async () => ({ data: [issue] }),
      createComment: async ({ body }) => {
        const c = { id: counter++, body, user: bot };
        cs.push(c);
        return { data: c };
      },
      updateComment: async ({ comment_id, body }) => {
        cs.find((c) => c.id === comment_id).body = body;
      },
      setLabels: async ({ labels }) => {
        issue.labels = labels.map((name) => ({ name }));
      },
    },
    pulls: { list: async () => ({ data: [] }) },
    repos: {
      getCollaboratorPermissionLevel: async () => ({ data: { permission: "write" } }),
    },
  };
  const github = { rest, paginate: async (fn, args) => (await fn(args)).data };
  const cmd = async (id, command, when) =>
    run({
      github,
      context: {
        repo: { owner: "test", repo: "test" },
        eventName: "issue_comment",
        payload: {
          issue,
          comment: {
            id,
            body: command,
            user: actor,
            created_at: new Date(when).toISOString(),
          },
        },
      },
    });
  const start = Date.now() - 60_000;
  await cmd(101, `/claim codex ${session}`, start);
  assert.equal(readState(cs).state.session, session);
  await cmd(102, `/claim codex ${other}`, start + 1000);
  assert.equal(readState(cs).state.session, session);
  await cmd(103, `/heartbeat ${other} c101`, start + 2000);
  assert.equal(readState(cs).state.heartbeatAt, new Date(start).toISOString());
  await cmd(104, `/heartbeat ${session} c101`, start + 3000);
  assert.equal(readState(cs).state.heartbeatAt, new Date(start + 3000).toISOString());
  await cmd(105, `/release ${session} c101`, start + 4000);
  assert.equal(readState(cs).state.phase, "released");
  await cmd(106, `/claim codex ${other}`, start + 5000);
  assert.equal(readState(cs).state.lease, "c106");
  await cmd(107, `/release ${session} c101`, start + 6000);
  assert.equal(readState(cs).state.phase, "active");
  assert(issue.labels.some((l) => l.name === "prio:p2"));
});
