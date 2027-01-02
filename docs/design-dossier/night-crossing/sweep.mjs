// From the repository root, run with Node 24 and --experimental-transform-types.
// An optional checkout path lets the same probe run against a different engine revision.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith(".ts") && /^\.\/[^.]+$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const enginePath = resolve(process.argv[2] ?? ".", "src/engine/run.ts");
const { Run, TICKS_PER_SECOND } = await import(pathToFileURL(enginePath).href);
const seeds = [1, 2, 3, 7, 11, 19, 31, 42];
const decisionSeconds = [8, 15, 25];
const policies = [
  { name: "Limit repeats (10%)", actions: [{ type: "fix", id: "budget", on: true }] },
  { name: "Refuse overflow (30)", actions: [{ type: "fix", id: "shed", on: true }] },
  {
    name: "Refuse overflow (12)",
    actions: [
      { type: "dial", id: "shed", value: 12 },
      { type: "fix", id: "shed", on: true },
    ],
  },
];

function measure(seed, actions) {
  const run = new Run("retry-storm", "timed", seed, actions);
  let dispatchedRetries = 0;
  let capRefusals = 0;
  let waitingAtFaultEnd = 0;
  let recoveredAt = null;
  let healthySamples = 0;

  while (!run.over) {
    run.step(TICKS_PER_SECOND);
    const edge = run.world.takeFlows().get("checkout>payment");
    dispatchedRetries += edge?.retry ?? 0;
    // The breaker is disabled in these arms. Only the cap emits this edge's fail event.
    capRefusals += edge?.fail ?? 0;
    const waiting = run.world.nodes().find((node) => node.id === "payment").queue;
    const sample = run.samples.at(-1);
    const finished = sample.ok + sample.failed;

    if (run.seconds === run.scenario.faultUntil) waitingAtFaultEnd = waiting;
    if (run.seconds <= run.scenario.faultUntil) continue;

    const stable = waiting <= 20 && finished > 0 && sample.ok / finished >= 0.95;
    healthySamples = stable ? healthySamples + 1 : 0;
    if (healthySamples === 3 && recoveredAt === null) recoveredAt = run.seconds;
  }

  return {
    arrivals: run.world.offeredTotal,
    failed: run.world.failedTotal,
    dispatchedRetries,
    capRefusals,
    waitingAtFaultEnd,
    recoveredAt,
  };
}

function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function summarize(policy, decisionSecond, runs) {
  const recoveries = runs.flatMap(({ recoveredAt }) =>
    recoveredAt === null ? [] : [recoveredAt],
  );
  return {
    policy,
    decisionSecond,
    failed: median(runs.map((run) => run.failed)),
    dispatchedRetries: median(runs.map((run) => run.dispatchedRetries)),
    capRefusals: median(runs.map((run) => run.capRefusals)),
    waitingAtFaultEnd: median(runs.map((run) => run.waitingAtFaultEnd)),
    recovered: `${recoveries.length}/${runs.length}`,
    recoveredAt: recoveries.length ? median(recoveries) : "—",
  };
}

const baseline = seeds.map((seed) => measure(seed, []));
const rows = [summarize("Untreated", "—", baseline)];

for (const second of decisionSeconds) {
  for (const policy of policies) {
    const actions = policy.actions.map((action) => ({
      ...action,
      tick: second * TICKS_PER_SECOND,
    }));
    const runs = seeds.map((seed, index) => {
      const run = measure(seed, actions);
      assert.equal(
        run.arrivals,
        baseline[index].arrivals,
        "Each comparison needs the same arrivals",
      );
      assert.deepEqual(
        run,
        measure(seed, actions),
        "Repeating the same action log must agree",
      );
      return run;
    });
    rows.push(summarize(policy.name, second, runs));
  }
}

console.table(rows);
