"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { violations } = require("./referee.cjs");

const OWNER = 1;
const problems = (author, ref, body = "") =>
  violations({
    pr: {
      number: 5,
      body,
      draft: false,
      head: { ref, sha: "a".repeat(40) },
      base: { repo: { owner: { id: OWNER } } },
      user: { id: author },
    },
    s: null,
    issue: null,
    files: ["src/a.ts"],
    others: [],
    now: Date.now(),
  });
const refused = (errors) => errors.some((e) => e.includes("non-owner account"));

test("an agent pull request from the owner's account is refused", () => {
  for (const [ref, body] of [
    ["agent/claude/issue-1-20270102T100000Z-aabbccddeeff-x", "Closes #1"],
    ["codex/native-branch", "Closes #1"],
    ["any-branch", "Part of #1"],
  ])
    assert.ok(
      refused(problems(OWNER, ref, body)),
      `${ref}: keep the non-owner check in violations() in referee.cjs`,
    );
});

test("another account and the owner's ordinary pull requests are not", () => {
  assert.ok(!refused(problems(2, "claude/native-branch", "Closes #1")));
  assert.deepEqual(problems(OWNER, "fix/typo"), []);
});
