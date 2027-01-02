"use strict";

const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");
const { test } = require("node:test");

const exec = promisify(execFile);
const root = path.resolve(__dirname, "../..");

test("six real concurrent worktrees from one base, with no shared mutable checkout", async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "faultline-worktrees-"));
  const repo = path.join(tmp, "repo");
  const bin = path.join(tmp, "bin");
  const origin = path.join(tmp, "yaaf-some", "fault-line.git");
  const helpers = path.join(repo, "scripts");
  const coord = path.join(repo, ".github", "agent-coordination");
  const git = (args) => exec("git", ["-C", repo, ...args]);
  try {
    await fs.mkdir(helpers, { recursive: true });
    await fs.mkdir(coord, { recursive: true });
    await fs.mkdir(bin, { recursive: true });
    const helper = path.join(helpers, "agent-worktree.sh");
    await fs.copyFile(path.join(root, "scripts", "agent-worktree.sh"), helper);
    await fs.chmod(helper, 0o755);
    await fs.copyFile(
      path.join(__dirname, "referee.cjs"),
      path.join(coord, "referee.cjs"),
    );
    await git(["init", "-q", "-b", "main"]);
    await git(["add", "."]);
    await git([
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "-qm",
      "seed",
    ]);
    await fs.mkdir(path.dirname(origin), { recursive: true });
    await exec("git", ["clone", "-q", "--bare", repo, origin]);
    await git(["remote", "add", "origin", origin]);

    // Only GitHub metadata is mocked; actual worktree and fetch operations run in parallel.
    const gh = path.join(bin, "gh");
    await fs.writeFile(
      gh,
      `#!/usr/bin/env node
const args=process.argv.slice(2);
if(args[0]==="api"&&args[1]==="repos/yaaf-some/fault-line"){console.log("yaaf-some/fault-line");process.exit(0);}
if(args[1]==="user"){console.log(42);process.exit(0);}
const n=Number(args[1].match(/issues\\/(\\d+)\\/comments/)[1]);
const {makeLease,stateRecord}=require(process.cwd()+"/.github/agent-coordination/referee.cjs");
const session="20270102T100000Z-"+n.toString(16).padStart(12,"0");
const s=makeLease({provider:n<=4?"codex":n===5?"claude":"gemini",session,actor:{id:42,login:"warband"},lease:"c"+(100+n),createdAt:new Date().toISOString(),paths:["src/engine/"+n+".ts"]});
console.log(JSON.stringify([[{id:n,user:{login:"github-actions[bot]",type:"Bot"},body:stateRecord(s)}]]));
`,
      { mode: 0o755 },
    );
    // A git wrapper that holds each fetch and worktree step open and records any
    // overlap, so the race fails every time instead of now and then.
    const realGit = (await exec("sh", ["-c", "command -v git"])).stdout.trim();
    const busy = path.join(tmp, "busy");
    const overlap = path.join(tmp, "overlap");
    await fs.writeFile(
      path.join(bin, "git"),
      `#!/bin/sh
case " $* " in
  *" fetch "*|*" worktree add "*)
    if mkdir "${busy}" 2>/dev/null; then owner=1; else owner=; : > "${overlap}"; fi
    sleep 0.2
    "${realGit}" "$@"; code=$?
    [ -z "$owner" ] || rmdir "${busy}"
    exit $code ;;
esac
exec "${realGit}" "$@"
`,
      { mode: 0o755 },
    );
    const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` };
    const sessions = Array.from({ length: 6 }, (_, i) => {
      const n = i + 1;
      return [
        String(n),
        n <= 4 ? "codex" : n === 5 ? "claude" : "gemini",
        `20270102T100000Z-${n.toString(16).padStart(12, "0")}`,
        `c${100 + n}`,
        `test-${n}`,
      ];
    });
    // Promise.all rejects on the first failure while the remaining worktree
    // processes are still writing. Wait for all children before cleanup.
    const results = await Promise.allSettled(
      sessions.map((args) => exec(helper, args, { cwd: repo, env })),
    );
    const failures = results.filter((r) => r.status === "rejected");
    await assert.rejects(
      fs.access(overlap),
      { code: "ENOENT" },
      "sessions ran git fetch or worktree add together; keep both under the lock in scripts/agent-worktree.sh",
    );
    assert.equal(failures.length, 0, failures.map((r) => String(r.reason)).join("\n"));
    const { stdout } = await git(["worktree", "list", "--porcelain"]);
    assert.equal((stdout.match(/^branch refs\/heads\/agent\//gm) || []).length, 6);
    assert.equal(new Set(stdout.match(/^HEAD \w+/gm)).size, 1);
    const bad = [...sessions[0]];
    bad[3] = "c999";
    await assert.rejects(
      exec(helper, bad, { cwd: repo, env }),
      /No matching confirmed active lease/,
    );
  } finally {
    await fs.rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
