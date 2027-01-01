// Ways the score or the model could be cheated or wrong, each found once and kept out.

import { describe, expect, test } from "vitest";
import { type Action, Run, simulate, TIMED_SECONDS } from "../../src/engine/run";
import { SCENARIOS } from "../../src/engine/scenarios";
import { MS, SECOND } from "../../src/engine/scheduler";
import { Stampede } from "../../src/engine/stampede";

const end = TIMED_SECONDS * 10;
const set = (tick: number, id: string, on: boolean): Action => ({
  tick,
  type: "fix",
  id,
  on,
});

describe("the score", () => {
  test("switching parts off at the last second does not hide what they cost", () => {
    const ids = SCENARIOS["retry-storm"].fixes.map((f) => f.id);
    const run = new Run("retry-storm", "timed", 1, [
      ...ids.map((id) => set(0, id, true)),
      ...ids.map((id) => set(end - 2, id, false)),
    ]);
    run.step(end);
    expect(run.result().met.cost).toBe(false);
  });

  test("failed requests count against latency", () => {
    // About half of all requests fail in this design. The rest are quick.
    for (const seed of [1, 2, 3]) {
      const { result } = simulate("blackout", ["dlq", "backpressure"], seed);
      expect(result.met.p99, `seed ${seed}`).toBe(false);
    }
  });
});

describe("the model", () => {
  test("switching autoscaling off cancels the capacity that was on its way", () => {
    const run = new Run("blackout", "sandbox", 1, [
      set(0, "autoscale", true),
      set(50, "autoscale", false),
      set(100, "autoscale", true),
    ]);
    const zone = () => run.world.nodes().find((n) => n.id === "az2")?.note;
    // Switched on again at 10 s, so the 15 s warm-up ends at 25 s, not at 15 s.
    run.step(200);
    expect(zone()).toBe("warming up");
    run.step(60);
    expect(zone()).toBe("zone 2 +6");
  });

  test("one query per key covers a background refresh too", () => {
    const world = new Stampede(1, SCENARIOS.stampede.load.value);
    world.fixes.add("singleflight").add("swr");
    world.apply();
    // The two private steps that can ask the database for the same missing key.
    const inside = world as unknown as {
      refresh(key: number): void;
      read(key: number, done: (ok: boolean) => void): void;
    };
    const asked = () => world.slices.reduce((n, slice) => n + slice.attempts, 0);
    inside.refresh(99_999);
    inside.read(99_999, () => {});
    world.clock.advance(5 * MS);
    expect(asked()).toBe(1);
    world.clock.advance(5 * SECOND);
    expect(asked()).toBe(1);
  });
});
