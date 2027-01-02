"use strict";

// Metadata only. Never execute PR content. This module is loaded from trusted main.
const PROVIDERS = ["codex", "claude", "copilot", "gemini", "opencode"];
const SESSION = /^\d{8}T\d{6}Z-[a-f0-9]{12}$/;
const BRANCH =
  /^agent\/(codex|claude|copilot|gemini|opencode)\/issue-(\d+)-(\d{8}T\d{6}Z-[a-f0-9]{12})-[a-z0-9][a-z0-9-]*$/;
const LEASE_MS = 4 * 60 * 60 * 1000;
const LIFE = [
  "ready",
  "claimed",
  "in-review",
  "blocked",
  "needs-human",
  "collision",
  "stale",
].map((s) => `status:${s}`);
const MARKER = "<!-- AGENT-COORD-STATE v1 -->";
const BOT = "github-actions[bot]";
const COMMAND = /^\s*\/(claim|heartbeat|release|takeover|delegate|bind)\b/;
const RECEIPT = "<!-- AGENT-COORD-COMMAND:";
const bot = (c) => c.user?.login === BOT && c.user?.type === "Bot";
function compareStamp(aTime, aId, bTime, bId) {
  const delta = ms(aTime) - ms(bTime);
  if (delta) return Math.sign(delta);
  // Comment commands sort before PR fallback claims at the same server second.
  if (aId[0] !== bId[0]) return aId[0] < bId[0] ? -1 : 1;
  const a = BigInt(aId.slice(1)),
    b = BigInt(bId.slice(1));
  return a < b ? -1 : a > b ? 1 : 0;
}
function receiptFor(list, id) {
  return list.find((c) => bot(c) && c.body?.startsWith(`${RECEIPT + id} -->\n`));
}
function pendingCommands(list) {
  const receipts = new Set(
    list
      .filter(bot)
      .map((c) => c.body?.match(/^<!-- AGENT-COORD-COMMAND:(\d+) -->/)?.[1])
      .filter(Boolean),
  );
  return list.filter(
    (c) =>
      !bot(c) &&
      c.user?.id &&
      (!c.author_association ||
        ["OWNER", "MEMBER", "COLLABORATOR"].includes(c.author_association)) &&
      COMMAND.test(c.body || "") &&
      !receipts.has(String(c.id)),
  );
}
function nativeBranch(provider, ref) {
  return (
    typeof ref === "string" &&
    ref.startsWith(`${provider}/`) &&
    /^[A-Za-z0-9._/-]{1,180}$/.test(ref) &&
    !ref.includes("..") &&
    !ref.endsWith(".") &&
    !ref.split("/").some((p) => !p || p.startsWith(".") || p.endsWith(".lock"))
  );
}

const names = (x) => (x.labels || []).map((l) => (typeof l === "string" ? l : l.name));
const ms = (x) => Date.parse(x);
const iso = (x) => new Date(x).toISOString();
function scope(body = "") {
  const match = body.match(
    /^### Allowed File Scope\s*\r?\n([\s\S]*?)(?=^### |$(?![\s\S]))/m,
  );
  if (!match) throw Error("Missing Allowed File Scope");
  const paths = match[1]
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (
    !paths.length ||
    paths.some(
      (p) =>
        !/^[A-Za-z0-9._/-]+(?:\/\*\*)?$/.test(p) ||
        p.split("/").some((s) => !s || s === "." || s === "..") ||
        p.startsWith("/"),
    )
  ) {
    throw Error(
      "Scope must be one exact repository-relative path or directory/** per line",
    );
  }
  return [...new Set(paths)].sort();
}
function covers(pattern, path) {
  return pattern.endsWith("/**")
    ? path.startsWith(pattern.slice(0, -2))
    : path === pattern;
}
function overlaps(a, b) {
  return (
    a === b ||
    covers(a, b.endsWith("/**") ? b.slice(0, -2) : b) ||
    covers(b, a.endsWith("/**") ? a.slice(0, -2) : a)
  );
}
function linked(pr) {
  const branch = BRANCH.exec(pr.head.ref);
  const refs = [
    ...new Set(
      [...(pr.body || "").matchAll(/\b(?:closes|fixes|refs|part of)\s+#(\d+)\b/gi)].map(
        (m) => Number(m[1]),
      ),
    ),
  ];
  if (branch) refs.push(Number(branch[2]));
  const ids = [...new Set(refs)];
  return {
    branch,
    ids,
    issue: ids.length === 1 ? ids[0] : null,
    coordinated:
      pr.head.ref.startsWith("agent/") ||
      PROVIDERS.some((p) => pr.head.ref.startsWith(`${p}/`)) ||
      ids.length > 0,
  };
}
function handoff(body = "") {
  const parts = [
    ...body.matchAll(/<!-- AGENT-HANDOFF -->[\s\S]*?<!-- \/AGENT-HANDOFF -->/g),
  ];
  if (parts.length !== 1) return null;
  const raw = parts[0][0];
  const field = (k) =>
    raw.match(new RegExp(`^- \\*\\*${k}:\\*\\* (.+)$`, "m"))?.[1]?.trim();
  const provider = field("Provider"),
    session = field("Session"),
    lease = field("Lease"),
    issue = field("Issue"),
    branch = field("Branch"),
    outcome = field("Outcome");
  if (
    !PROVIDERS.includes(provider) ||
    !SESSION.test(session || "") ||
    !/^[cp]\d+$/.test(lease || "") ||
    !/^#\d+$/.test(issue || "") ||
    !branch ||
    !["ready-for-review", "partial-handoff", "blocked"].includes(outcome) ||
    !["Done", "Decisions Made", "Files Touched", "Blockers / Next Step"].every((h) =>
      raw.includes(`#### ${h}`),
    )
  )
    return null;
  return {
    raw,
    provider,
    session,
    lease,
    issue: Number(issue.slice(1)),
    branch,
    outcome,
  };
}
function readState(comments) {
  const matches = comments.filter(
    (c) =>
      c.user?.login === BOT &&
      c.user?.type === "Bot" &&
      c.body?.startsWith(`${MARKER}\n`),
  );
  if (matches.length > 1)
    throw Error("Multiple referee state records; maintainer intervention required");
  if (!matches.length) return { comment: null, state: null };
  const c = matches[0],
    m = c.body.match(/\n\x60\x60\x60json\n([\s\S]*?)\n\x60\x60\x60/);
  if (!m) throw Error("Corrupt referee state");
  const state = JSON.parse(m[1]);
  if (state.version !== 1) throw Error("Unknown referee state version");
  if (
    !PROVIDERS.includes(state.provider) ||
    !SESSION.test(state.session || "") ||
    !/^[cp]\d+$/.test(state.lease || "") ||
    !/^[cp]\d+$/.test(state.lastEventId || "") ||
    !Number.isSafeInteger(state.actorId) ||
    !Array.isArray(state.paths) ||
    !["active", "blocked", "stale", "released", "merged"].includes(state.phase) ||
    ![state.claimedAt, state.heartbeatAt, state.expiresAt, state.lastEventAt].every((x) =>
      Number.isFinite(ms(x)),
    )
  )
    throw Error("Invalid referee lease; fail closed");
  return { comment: c, state };
}
function fresh(s, now) {
  return !!s && s.phase === "active" && ms(s.expiresAt) > now;
}
function stateRecord(s) {
  return (
    MARKER +
    "\nAgent coordination lease (referee-managed).\n\n\x60\x60\x60json\n" +
    JSON.stringify(s, null, 2) +
    "\n\x60\x60\x60"
  );
}
function makeLease({ provider, session, actor, lease, createdAt, paths }) {
  const t = ms(createdAt);
  return {
    version: 1,
    phase: "active",
    provider,
    session,
    actor: actor.login,
    actorId: actor.id,
    lease: String(lease),
    claimedAt: iso(t),
    heartbeatAt: iso(t),
    expiresAt: iso(t + LEASE_MS),
    paths,
    lastEventAt: iso(t),
    lastEventId: String(lease),
  };
}
function ownership(s, p, h) {
  const l = linked(p),
    b = l.branch;
  const branchMatches = s?.boundBranch
    ? p.head.ref === s.boundBranch
    : !!b && b[1] === h?.provider && b[3] === h?.session;
  return (
    !!s &&
    branchMatches &&
    !!h &&
    l.issue === h.issue &&
    h.branch === p.head.ref &&
    h.provider === s.provider &&
    h.session === s.session &&
    h.lease === s.lease &&
    p.user?.id === s.actorId
  );
}
function filePaths(files) {
  return [
    ...new Set(files.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean))),
  ];
}
function violations({ pr, s, issue, files, others, now }) {
  const l = linked(pr),
    h = handoff(pr.body || ""),
    errs = [];
  if (!l.coordinated) {
    for (const o of others)
      if (o.pr.number !== pr.number && linked(o.pr).coordinated) {
        const hits = files.filter((f) => o.files.includes(f));
        if (hits.length) errs.push(`Overlapping PR #${o.pr.number}: ${hits.join(", ")}`);
      }
    return errs;
  }
  if (
    (!l.branch && s?.boundBranch !== pr.head.ref) ||
    !l.issue ||
    !issue ||
    issue.state !== "open"
  )
    errs.push("Exactly one parent issue and timestamped agent branch required");
  if (!s || !fresh(s, now))
    errs.push("No valid active lease (expired, released, or blocked)");
  if (
    issue &&
    names(issue).some((x) =>
      ["status:blocked", "status:needs-human", "status:stale"].includes(x),
    )
  )
    errs.push("Issue blocked or needs human");
  if (!ownership(s, pr, h))
    errs.push("Handoff, branch, claim generation or PR actor does not match");
  if (pr.draft) errs.push("PR is still draft");
  if (h?.outcome !== "ready-for-review")
    errs.push("Handoff outcome must be ready-for-review to merge");
  if (issue && s) {
    try {
      if (JSON.stringify(scope(issue.body)) !== JSON.stringify(s.paths))
        errs.push("Issue scope changed after claim");
    } catch (e) {
      errs.push(e.message);
    }
    const outside = files.filter((f) => !s.paths.some((p) => covers(p, f)));
    if (outside.length) errs.push(`Outside scope: ${outside.join(", ")}`);
  }
  for (const o of others) {
    if (o.pr.number === pr.number) continue;
    if (o.pr.head.sha === pr.head.sha)
      errs.push(`Overlapping PR #${o.pr.number} has the same head SHA`);
    if (l.ids.some((id) => linked(o.pr).ids.includes(id)))
      errs.push(`Duplicate issue claim: PR #${o.pr.number}`);
    const hits = files.filter((f) => o.files.includes(f));
    if (hits.length) errs.push(`Overlapping PR #${o.pr.number}: ${hits.join(", ")}`);
  }
  return errs;
}
async function run({ github, context, mode = "referee", prNumber }) {
  const { owner, repo } = context.repo,
    R = { owner, repo },
    I = github.rest.issues,
    P = github.rest.pulls;
  const now = Date.now();
  const commentCache = new Map(),
    permissionCache = new Map();
  let issueList, prSnapshot;
  const getIssue = async (n) => (await I.get({ ...R, issue_number: n })).data;
  const comments = async (n) => {
    if (!commentCache.has(n))
      commentCache.set(
        n,
        await github.paginate(I.listComments, { ...R, issue_number: n, per_page: 100 }),
      );
    return commentCache.get(n);
  };
  const openIssues = async () =>
    (issueList ??= (
      await github.paginate(I.listForRepo, { ...R, state: "open", per_page: 100 })
    ).filter((i) => !i.pull_request));
  const stateFor = async (n) => readState(await comments(n));
  const writeComment = async (n, existing, body) => {
    const result = existing
      ? await I.updateComment({ ...R, comment_id: existing.id, body })
      : await I.createComment({ ...R, issue_number: n, body });
    // The cache is per-run only; all persisted authority remains on GitHub.
    const list = await comments(n);
    if (existing) {
      const index = list.findIndex((c) => c.id === existing.id);
      if (index >= 0) list[index] = { ...existing, ...result?.data, body };
    } else if (result?.data && !list.some((c) => c.id === result.data.id))
      list.push(result.data);
    else if (!result?.data) commentCache.delete(n);
    return result;
  };
  const putState = async (n, record, s) =>
    writeComment(n, record.comment, stateRecord(s));
  const sticky = async (n, marker, body) => {
    const list = await comments(n),
      c = list.find(
        (x) =>
          x.user?.login === BOT &&
          x.user?.type === "Bot" &&
          x.body?.startsWith(`${marker}\n`),
      );
    const value = `${marker}\n${body}`;
    if (c?.body === value) return;
    return writeComment(n, c, value);
  };

  const permission = async (username) => {
    if (!permissionCache.has(username)) {
      let value;
      try {
        value = (
          await github.rest.repos.getCollaboratorPermissionLevel({ ...R, username })
        ).data.permission;
      } catch (e) {
        if (e.status === 404) value = "none";
        else throw e;
      }
      permissionCache.set(username, value);
    }
    return permissionCache.get(username);
  };
  const allowed = async (user) =>
    ["admin", "maintain", "write"].includes(await permission(user.login));
  const replace = async (n, remove, add) => {
    const current = names(await getIssue(n)),
      next = [...new Set([...current.filter((x) => !remove(x)), ...add])].sort();
    if (JSON.stringify([...current].sort()) !== JSON.stringify(next))
      await I.setLabels({ ...R, issue_number: n, labels: next });
  };
  const lifecycle = (n, labels) =>
    replace(n, (x) => LIFE.includes(x) || x.startsWith("agent:"), labels);
  const openPRs = async () =>
    github.paginate(P.list, { ...R, state: "open", base: "main", per_page: 100 });
  const files = async (p) => {
    if (p.changed_files > 3000) throw Error("PR exceeds API file-list limit");
    const detail = (await P.get({ ...R, pull_number: p.number })).data;
    if (detail.changed_files > 3000) throw Error("PR exceeds API file-list limit");
    const result = await github.paginate(P.listFiles, {
      ...R,
      pull_number: p.number,
      per_page: 100,
    });
    if (
      (await P.get({ ...R, pull_number: p.number })).data.head.sha !== detail.head.sha ||
      p.head.sha !== detail.head.sha
    )
      throw Error("PR head changed during file enumeration");
    if (result.length !== detail.changed_files)
      throw Error(`Incomplete list of files in PR #${p.number}`);
    return filePaths(result);
  };
  const snapshot = async () => {
    if (prSnapshot) return prSnapshot;
    const open = await openPRs(),
      list = [];
    for (const p of open) {
      const pr = (await P.get({ ...R, pull_number: p.number })).data;
      if (pr.state === "open") list.push({ pr, files: await files(pr) });
    }
    prSnapshot = list;
    return list;
  };
  const issueFor = async (n) => {
    if (!n) return null;
    try {
      const i = await getIssue(n);
      return i.pull_request ? null : i;
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  };
  async function preflightScope(paths, skip, session, fallbackPrId) {
    for (const i of await openIssues()) {
      if (i.number === skip || (i.comments === 0 && !commentCache.has(i.number)))
        continue;
      const { state: s } = await stateFor(i.number);
      if (s?.session === session)
        return `Session ID already used on #${i.number}; generate a new session.`;
      if (
        s &&
        ["active", "blocked", "stale", "review"].includes(s.phase) &&
        s.paths.some((a) => paths.some((b) => overlaps(a, b)))
      )
        return `Scope overlaps reservation #${i.number}. Split the issue before claiming.`;
    }
    for (const { pr, files } of await snapshot()) {
      if (fallbackPrId && String(pr.id) === fallbackPrId) continue;
      if (linked(pr).ids.includes(skip))
        return `PR #${pr.number} already references this issue; resolve it first.`;
      if (files.some((f) => paths.some((p) => covers(p, f))))
        return `Scope overlaps changed files in PR #${pr.number}.`;
    }
    return null;
  }
  async function startClaim(issue, provider, session, actor, id, date, controller) {
    const record = await stateFor(issue.number),
      s = record.state,
      n = issue.number;
    const labels = names(issue);
    if (s?.lease === String(id) && s.session === session && s.actorId === actor.id)
      return (
        "Claimed by " +
        provider +
        "/" +
        session +
        "; lease " +
        s.lease +
        " expires " +
        s.expiresAt +
        ". Wait for this confirmation before editing."
      );
    if (s && compareStamp(date, String(id), s.lastEventAt, s.lastEventId) <= 0)
      return "Stale or replayed claim command.";
    if (s?.session === session) return "Session ID already used; generate a new session.";
    if (
      s?.phase === "active" ||
      s?.phase === "blocked" ||
      s?.phase === "stale" ||
      labels.some((x) =>
        [
          "status:claimed",
          "status:in-review",
          "status:blocked",
          "status:needs-human",
          "status:stale",
        ].includes(x),
      )
    )
      return "Already claimed or blocked; an explicit release/takeover is required.";
    if (issue.state !== "open" || !labels.includes("status:ready"))
      return "Issue is not ready.";
    let paths;
    try {
      paths = scope(issue.body);
    } catch (e) {
      return e.message;
    }
    const conflict = await preflightScope(
      paths,
      n,
      session,
      String(id).startsWith("p") ? String(id).slice(1) : null,
    );
    if (conflict) return conflict;
    const next = makeLease({
      provider,
      session,
      actor,
      lease: id,
      createdAt: date,
      paths,
    });
    if (controller) {
      next.controllerId = controller.id;
      next.controller = controller.login;
    }
    // A delayed command must not create an already-expired lease.
    if (!fresh(next, now))
      return "Command expired before processing; submit a new claim.";
    await putState(n, record, next);
    await lifecycle(n, ["status:claimed", `agent:${provider}`]);
    return (
      "Claimed by " +
      provider +
      "/" +
      session +
      "; lease " +
      next.lease +
      " expires " +
      next.expiresAt +
      ". Wait for this confirmation before editing."
    );
  }
  async function handleCommand(n, c) {
    const note = (_n, body) => sticky(n, `${RECEIPT + c.id} -->`, body);
    if (receiptFor(await comments(n), c.id)) return;
    if (!(await allowed(c.user))) return;
    const issue = await getIssue(n),
      args = c.body.trim().split(/\s+/);
    // A missed created event must not be reconstructed from a subsequently edited comment.
    if (
      !Number.isFinite(ms(c.created_at)) ||
      (c.updated_at && c.updated_at !== c.created_at)
    )
      return note(n, "Edited or invalid command; post a new comment.");
    if (issue.state !== "open") return note(n, "Issue closed; no command applied.");
    const [verb, provider, session, oldLease] = args;
    if (verb === "/claim" || verb === "/delegate") {
      if (
        !PROVIDERS.includes(provider) ||
        !SESSION.test(session) ||
        args.length !== (verb === "/claim" ? 3 : 4)
      )
        return note(
          n,
          "Usage: /claim PROVIDER SESSION or /delegate PROVIDER SESSION GITHUB_LOGIN",
        );
      if (verb === "/claim")
        return note(
          n,
          await startClaim(issue, provider, session, c.user, `c${c.id}`, c.created_at),
        );
      if (!["admin", "maintain"].includes(await permission(c.user.login)))
        return note(n, "Delegation requires maintainer permission.");
      if (!/^[A-Za-z0-9-]+(?:\[bot\])?$/.test(oldLease))
        return note(n, "Invalid delegate GitHub login.");
      let actor;
      try {
        actor = (await github.rest.users.getByUsername({ username: oldLease })).data;
      } catch (e) {
        if (e.status === 404) return note(n, "Delegate GitHub login not found.");
        throw e;
      }
      if (!actor?.id) return note(n, "Delegate actor ID unavailable.");
      return note(
        n,
        await startClaim(
          issue,
          provider,
          session,
          actor,
          `c${c.id}`,
          c.created_at,
          c.user,
        ),
      );
    }
    const record = await stateFor(n),
      s = record.state;
    if (!s) return note(n, "No lease exists.");
    if (compareStamp(c.created_at, `c${c.id}`, s.lastEventAt, s.lastEventId) <= 0)
      return note(n, "Already applied or superseded; inspect current lease state.");
    if (verb === "/takeover") {
      if (
        args.length !== 4 ||
        !PROVIDERS.includes(provider) ||
        !SESSION.test(session) ||
        oldLease !== s.lease
      )
        return note(n, "Usage: /takeover <provider> <new session> <old lease>");
      if (issue.state !== "open" || !["active", "blocked", "stale"].includes(s.phase))
        return note(
          n,
          "Takeover requires an open issue with an expired or blocked reservation.",
        );
      if (!["admin", "maintain"].includes(await permission(c.user.login)))
        return note(n, "Takeover requires maintainer permission.");
      if (fresh(s, ms(c.created_at)))
        return note(n, "Active lease must be released or expire before takeover.");
      if (s.session === session) return note(n, "Takeover requires a new session ID.");
      if ((await openPRs()).some((p) => linked(p).ids.includes(n)))
        return note(
          n,
          "Close old PR(s) before takeover; preserve partial work in their handoff.",
        );
      let paths;
      try {
        paths = scope(issue.body);
      } catch (e) {
        return note(n, e.message);
      }
      const conflict = await preflightScope(paths, n, session);
      if (conflict) return note(n, conflict);
      const next = makeLease({
        provider,
        session,
        actor: c.user,
        lease: `c${c.id}`,
        createdAt: c.created_at,
        paths,
      });
      if (!fresh(next, now)) return note(n, "Takeover command expired.");
      await putState(n, record, next);
      await lifecycle(n, ["status:claimed", `agent:${provider}`]);
      return note(
        n,
        "New lease " +
          next.lease +
          " for " +
          provider +
          "/" +
          session +
          " until " +
          next.expiresAt,
      );
    }
    // heartbeat/release arguments are SESSION LEASE, not provider.
    if (
      args.length !== (verb === "/bind" ? 4 : 3) ||
      provider !== s.session ||
      session !== s.lease ||
      (c.user.id !== s.actorId && c.user.id !== s.controllerId)
    )
      return note(
        n,
        "Session, lease generation, or claiming GitHub actor does not match.",
      );
    if (
      !fresh(s, ms(c.created_at)) ||
      names(issue).some((x) =>
        ["status:blocked", "status:needs-human", "status:stale"].includes(x),
      )
    )
      return note(n, "Lease expired or blocked; maintainer takeover required.");
    if (verb === "/bind") {
      if (!nativeBranch(s.provider, oldLease))
        return note(
          n,
          "Bind requires an exact provider-native branch, e.g. copilot/task-name.",
        );
      if (s.boundBranch && s.boundBranch !== oldLease)
        return note(
          n,
          "Lease already bound to another branch; release and create a new session.",
        );
      for (const other of await openIssues()) {
        if (
          other.number !== n &&
          (await stateFor(other.number)).state?.boundBranch === oldLease
        )
          return note(n, `Branch already reserved on #${other.number}`);
      }
      if (
        (await openPRs()).some(
          (p) =>
            p.head.ref === oldLease &&
            (p.user?.id !== s.actorId || !linked(p).ids.includes(n)),
        )
      )
        return note(n, "Branch belongs to another PR or actor.");
      await putState(n, record, {
        ...s,
        boundBranch: oldLease,
        lastEventAt: c.created_at,
        lastEventId: `c${c.id}`,
      });
      return note(n, `Lease ${s.lease} bound to ${oldLease}`);
    }
    if (verb === "/heartbeat") {
      const t = ms(c.created_at);
      if (t >= ms(s.expiresAt) || t < ms(s.heartbeatAt))
        return note(n, "Heartbeat was too late or stale.");
      await putState(n, record, {
        ...s,
        heartbeatAt: iso(t),
        expiresAt: iso(t + LEASE_MS),
        lastEventAt: c.created_at,
        lastEventId: `c${c.id}`,
      });
      return note(n, `Lease ${s.lease} renewed until ${iso(t + LEASE_MS)}`);
    }
    if ((await openPRs()).some((p) => linked(p).ids.includes(n)))
      return note(n, "Close linked PRs before releasing the reservation.");
    await putState(n, record, {
      ...s,
      phase: "released",
      lastEventAt: c.created_at,
      lastEventId: `c${c.id}`,
    });
    await lifecycle(n, ["status:ready"]);
    return note(n, `Released lease ${s.lease}`);
  }
  async function reservationViolations(pr, files) {
    const l = linked(pr),
      errs = [];
    for (const i of await openIssues()) {
      if (i.number === l.issue || (i.comments === 0 && !commentCache.has(i.number)))
        continue;
      const { state: s } = await stateFor(i.number);
      if (!s || !["active", "stale", "blocked"].includes(s.phase)) continue;
      const hits = files.filter((f) => s.paths.some((p) => covers(p, f)));
      if (hits.length)
        errs.push(`Overlapping reservation #${i.number}: ${hits.join(", ")}`);
    }
    return errs;
  }
  async function replayCommands() {
    const pending = [];
    for (const i of await openIssues()) {
      if (i.comments === 0) continue;
      for (const c of pendingCommands(await comments(i.number)))
        pending.push({ n: i.number, c });
    }
    // Direct event delivery can race API visibility; include the event payload if absent.
    const e = context.payload;
    if (
      context.eventName === "issue_comment" &&
      !e.issue?.pull_request &&
      e.comment?.user &&
      COMMAND.test(e.comment.body || "") &&
      !pending.some((x) => x.c.id === e.comment.id) &&
      !(await comments(e.issue.number)).some((c) => c.id === e.comment.id) &&
      !receiptFor(await comments(e.issue.number), e.comment.id)
    )
      pending.push({ n: e.issue.number, c: e.comment });
    pending.sort((a, b) =>
      compareStamp(a.c.created_at, `c${a.c.id}`, b.c.created_at, `c${b.c.id}`),
    );
    // Each bot receipt is a durable acknowledgement. A scheduled run can recover
    // commands if their individual workflow was cancelled or never delivered.
    for (const { n, c } of pending) await handleCommand(n, c);
  }
  async function closeOrMerge(n) {
    if (!n) return;
    const p = (await P.get({ ...R, pull_number: n })).data,
      l = linked(p);
    if (p.state !== "closed" || !l.issue) return;
    const i = await issueFor(l.issue);
    if (!i) return;
    const record = await stateFor(i.number),
      s = record.state;
    if (!ownership(s, p, handoff(p.body || ""))) return;
    const other = (await openPRs()).some((o) => linked(o).ids.includes(i.number));
    if (other) return; // never release another still-open reservation
    if (s.phase === "merged" || s.phase === "released") return;
    if (!p.merged && ["stale", "blocked"].includes(s.phase)) return;
    const complete =
      p.merged &&
      (i.state === "closed" ||
        new RegExp(`\\b(?:closes|fixes)\\s+#${i.number}\\b`, "i").test(p.body || ""));
    await putState(i.number, record, {
      ...s,
      phase: complete ? "merged" : "released",
      closedPr: n,
      closedAt: iso(now),
    });
    await lifecycle(i.number, i.state === "open" && !complete ? ["status:ready"] : []);
  }
  async function process() {
    if (context.eventName === "issue_comment") {
      if (
        context.payload.issue?.pull_request ||
        !context.payload.comment?.user ||
        !(await allowed(context.payload.comment.user))
      )
        return;
      if (
        receiptFor(
          await comments(context.payload.issue.number),
          context.payload.comment.id,
        )
      )
        return;
    }
    await replayCommands();
    const prn =
      prNumber ||
      context.payload.pull_request?.number ||
      Number(context.payload.inputs?.merged_pr || 0);
    if (prn) await closeOrMerge(prn);
    const open = await snapshot();
    // PR fallback claim; a valid timestamped branch and trusted author are mandatory.
    if (prn && context.payload.action !== "closed") {
      const x = open.find((o) => o.pr.number === prn);
      if (x) {
        const p = x.pr,
          l = linked(p),
          i = await issueFor(l.issue);
        if (
          i &&
          l.branch &&
          (!(await stateFor(i.number)).state ||
            (await stateFor(i.number)).state.phase === "released") &&
          (await allowed(p.user))
        ) {
          const result = await startClaim(
            i,
            l.branch[1],
            l.branch[3],
            p.user,
            `p${p.id}`,
            p.created_at,
          );
          await sticky(
            p.number,
            "<!-- AGENT-COORD-AUTOCLAIM -->",
            `${result} Update the handoff Lease field before merge.`,
          );
        }
      }
    }
    // Expire reservations using server time. Never silently free abandoned work.
    const issues = await openIssues();
    for (const i of issues) {
      if (i.comments === 0 && !i.body?.includes("### Allowed File Scope")) continue;
      let r = await stateFor(i.number),
        s = r.state;
      if (
        s?.prNumber &&
        ["active", "blocked", "stale"].includes(s.phase) &&
        !open.some((o) => o.pr.number === s.prNumber)
      ) {
        await closeOrMerge(s.prNumber);
        r = await stateFor(i.number);
        s = r.state;
      }
      if (s?.phase === "active" && !fresh(s, now)) {
        await putState(i.number, r, { ...s, phase: "stale" });
        await lifecycle(i.number, [
          "status:stale",
          "status:needs-human",
          `agent:${s.provider}`,
        ]);
      } else if (
        s?.phase === "active" &&
        fresh(s, now) &&
        !names(i).some((x) =>
          [
            "status:blocked",
            "status:needs-human",
            "status:stale",
            "status:in-review",
            "status:claimed",
          ].includes(x),
        )
      ) {
        await lifecycle(i.number, ["status:claimed", `agent:${s.provider}`]);
      }
    }
    // Re-evaluate every linked/agent PR, including both sides of all collisions.
    const collidingIssues = new Set(),
      evaluatedIssues = new Map();
    for (const { pr: p, files: f } of open) {
      const l = linked(p),
        i = await issueFor(l.issue),
        r = i ? await stateFor(i.number) : { state: null },
        s = r.state,
        h = handoff(p.body || "");
      let errors = [
        ...violations({ pr: p, s, issue: i, files: f, others: open, now }),
        ...(await reservationViolations(p, f)),
      ];
      if (i && ownership(s, p, h) && h.outcome === "blocked" && s.phase === "active") {
        await putState(i.number, r, {
          ...s,
          phase: "blocked",
          prNumber: p.number,
          boundBranch: s.boundBranch || p.head.ref,
        });
        await lifecycle(i.number, [
          "status:blocked",
          "status:needs-human",
          `agent:${s.provider}`,
        ]);
        errors = [...new Set([...errors, "Blocked handoff"])];
      }
      if (i && ownership(s, p, h)) {
        if (
          s.phase === "active" &&
          h.outcome !== "blocked" &&
          s.prNumber !== p.number &&
          !(s.prNumber && open.some((o) => o.pr.number === s.prNumber))
        )
          await putState(i.number, r, {
            ...s,
            prNumber: p.number,
            boundBranch: s.boundBranch || p.head.ref,
          });
        await sticky(
          i.number,
          `<!-- AGENT-COORD-HANDOFF PR:${p.number} -->`,
          `Mirrored from PR #${p.number}\n\n${h.raw}`,
        );
        if (
          s.phase === "active" &&
          fresh(s, now) &&
          h.outcome === "ready-for-review" &&
          !errors.length
        )
          await lifecycle(i.number, ["status:in-review", `agent:${s.provider}`]);
        if (
          s.phase === "active" &&
          fresh(s, now) &&
          h.outcome === "partial-handoff" &&
          !names(i).some((x) =>
            ["status:blocked", "status:needs-human", "status:stale"].includes(x),
          )
        )
          await lifecycle(i.number, ["status:claimed", `agent:${s.provider}`]);
      }
      const collision = errors.some((e) =>
        /Duplicate issue claim|Overlapping PR|Overlapping reservation|does not match/.test(
          e,
        ),
      );
      if (i) {
        evaluatedIssues.set(i.number, i);
        if (collision) collidingIssues.add(i.number);
      }
      await replace(
        p.number,
        (x) => x === "status:collision",
        collision ? ["status:collision"] : [],
      );
      if (
        l.coordinated ||
        errors.length ||
        names(await getIssue(p.number)).includes("status:collision") ||
        (await comments(p.number)).some(
          (c) =>
            c.user?.login === BOT &&
            c.body?.startsWith("<!-- AGENT-COORD-COLLISION/GATE -->"),
        )
      )
        await sticky(
          p.number,
          "<!-- AGENT-COORD-COLLISION/GATE -->",
          errors.length
            ? `Coordination blocked:\n${errors.map((x) => `- ${x}`).join("\n")}`
            : "Coordination verified for this head and lease.",
        );
      // Refresh the same context on every open coordinated PR, including previously green conflicting heads.
      const desired = errors.length ? "failure" : "success",
        description = errors.length
          ? "Coordination blocked; see PR comment"
          : "Lease, scope and handoff verified";
      const statuses = (
        await github.rest.repos.getCombinedStatusForRef({
          ...R,
          ref: p.head.sha,
          per_page: 100,
        })
      ).data.statuses;
      if (
        !statuses.some(
          (s) =>
            s.context === "agent-coordination/gate" &&
            s.state === desired &&
            s.description === description,
        )
      )
        await github.rest.repos.createCommitStatus({
          ...R,
          sha: p.head.sha,
          state: desired,
          context: "agent-coordination/gate",
          description,
        });
    }
    // Clear resolved collision labels on open task issues, without touching unrelated labels.
    for (const i of issues)
      if (
        !i.pull_request &&
        (evaluatedIssues.has(i.number) || names(i).includes("status:collision"))
      )
        await replace(
          i.number,
          (x) => x === "status:collision",
          collidingIssues.has(i.number) ? ["status:collision"] : [],
        );
  }
  if (mode === "gate") {
    const p = (await P.get({ ...R, pull_number: prNumber })).data,
      l = linked(p);
    const i = await issueFor(l.issue),
      s = i ? (await stateFor(i.number)).state : null;
    const others = await snapshot();
    const f = await files(p);
    const errors = [
      ...violations({ pr: p, s, issue: i, files: f, others, now }),
      ...(await reservationViolations(p, f)),
    ];

    if (errors.length) throw Error(errors.join("\n"));
    if (
      p.head.sha !== context.payload.pull_request?.head.sha &&
      context.payload.pull_request
    )
      throw Error("PR head changed during verification");
    return;
  }
  await process();
}
module.exports = {
  run,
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
  SESSION,
};
