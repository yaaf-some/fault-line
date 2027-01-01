// The game's balance, checked over every mix of fixes and several seeds. If a change to the
// engine or to a scenario breaks one of these promises, adjust the scenario until they hold.
import { describe, expect, test } from "vitest";
import { type Grade, Run, simulate } from "../../src/engine/run";
import { SCENARIO_IDS, SCENARIOS, type ScenarioId } from "../../src/engine/scenarios";

const SEEDS = [1, 2, 3];
const passes = (grade: Grade) => grade === "S" || grade === "A";

function everyMix(id: ScenarioId): string[][] {
  const ids = SCENARIOS[id].fixes.map((fix) => fix.id);
  return Array.from({ length: 1 << ids.length }, (_, mask) =>
    ids.filter((_, i) => mask & (1 << i)),
  );
}

describe.each(SCENARIO_IDS)("%s", (id) => {
  const runs = everyMix(id).map((mix) => ({
    mix,
    grades: SEEDS.map((seed) => simulate(id, mix, seed).result.grade),
  }));
  const all = SCENARIOS[id].fixes.length;

  test("doing nothing loses", () => {
    expect(runs.find((run) => run.mix.length === 0)?.grades).toEqual(["F", "F", "F"]);
  });

  test("a player who reacts three seconds after the fault can still win", () => {
    const faultAt = SCENARIOS[id].faultFrom;
    const late = new Run(
      id,
      "timed",
      1,
      SCENARIOS[id].fixes.map((fix) => ({
        tick: (faultAt + 3) * 10,
        type: "fix",
        id: fix.id,
        on: true,
      })),
    );
    late.step(600);
    expect(passes(late.result().grade)).toBe(true);
  });

  test("at least two different mixes win on every seed", () => {
    const winners = runs.filter((run) => run.grades.every(passes));
    expect(winners.length).toBeGreaterThanOrEqual(2);
  });

  test("everything on survives but never earns the top grade", () => {
    expect(runs.find((run) => run.mix.length === all)?.grades).toEqual(["A", "A", "A"]);
  });

  test("a lean mix can earn the top grade", () => {
    expect(runs.some((run) => run.grades.every((grade) => grade === "S"))).toBe(true);
  });
});
