// The game's balance, checked over every mix of fixes and several seeds. If a change to the
// engine or to a scenario breaks one of these promises, adjust the scenario until they hold.
import { describe, expect, test } from "vitest";
import { type Grade, Run, served, simulate } from "../../src/engine/run";
import { SCENARIO_IDS, SCENARIOS, type ScenarioId } from "../../src/engine/scenarios";

const SEEDS = [1, 2, 3];
const passes = (grade: Grade) => grade === "S" || grade === "A";

function everyMix(id: ScenarioId): string[][] {
  const ids = SCENARIOS[id].fixes.map((fix) => fix.id);
  return Array.from({ length: 1 << ids.length }, (_, mask) =>
    ids.filter((_, i) => mask & (1 << i)),
  );
}

// One design per scenario that earns the top grade. Retry storm's needs its dials turned.
const ACE: Record<ScenarioId, { fix: string; dial?: number }[]> = {
  "retry-storm": [
    { fix: "timeout", dial: 1200 },
    { fix: "shed", dial: 20 },
  ],
  stampede: [{ fix: "singleflight" }, { fix: "cap" }],
  blackout: [{ fix: "dlq" }, { fix: "autoscale" }],
};

/** A timed run with these fixes, snapped in at this many seconds. */
function play(id: ScenarioId, mix: string[], at: number, seed = 1) {
  const run = new Run(
    id,
    "timed",
    seed,
    mix.map((fix) => ({ tick: at * 10, type: "fix", id: fix, on: true })),
  );
  run.step(600);
  return run.result();
}

describe.each(SCENARIO_IDS)("%s", (id) => {
  const runs = everyMix(id).map((mix) => ({
    mix,
    results: SEEDS.map((seed) => simulate(id, mix, seed).result),
  }));
  const all = SCENARIOS[id].fixes.length;
  const grades = (run: (typeof runs)[number]) => run.results.map((r) => r.grade);
  const winners = runs.filter((run) => grades(run).every(passes));

  test("doing nothing loses", () => {
    const nothing = runs.find((run) => run.mix.length === 0);
    expect(nothing && grades(nothing)).toEqual(["F", "F", "F"]);
  });

  test("a player who reacts three seconds after the fault can still win", () => {
    const at = SCENARIOS[id].faultFrom + 3;
    expect(winners.some((run) => passes(play(id, run.mix, at).grade))).toBe(true);
  });

  test("at least two different mixes win on every seed", () => {
    expect(winners.length).toBeGreaterThanOrEqual(2);
  });

  test("everything on keeps it up but costs too much", () => {
    const everything = runs.find((run) => run.mix.length === all);
    for (const result of everything?.results ?? []) {
      expect(result.met).toEqual({ p99: true, budget: true, cost: false });
      expect(result.grade).toBe("C");
    }
    expect(everything).toBeDefined();
  });

  test("no single switch earns the top grade", () => {
    for (const run of runs.filter((r) => r.mix.length === 1)) {
      expect(grades(run), run.mix[0]).not.toContain("S");
    }
  });

  test("the top grade can be earned", () => {
    for (const seed of SEEDS) {
      const run = new Run(
        id,
        "timed",
        seed,
        ACE[id].flatMap(({ fix, dial }) => [
          { tick: 0, type: "fix" as const, id: fix, on: true },
          ...(dial ? [{ tick: 0, type: "dial" as const, id: fix, value: dial }] : []),
        ]),
      );
      run.step(600);
      expect(run.result().grade).toBe("S");
    }
  });
});

describe("the share of requests served", () => {
  test("leaves out requests that are still in flight", () => {
    expect(served({ ok: 50, failed: 0, offered: 100 })).toBe(1);
    expect(served({ ok: 20, failed: 60, offered: 100 })).toBe(0.25);
  });

  test("is nothing when requests arrive and none finish", () => {
    expect(served({ ok: 0, failed: 0, offered: 100 })).toBe(0);
    expect(served({ ok: 0, failed: 0, offered: 0 })).toBe(1);
  });
});
