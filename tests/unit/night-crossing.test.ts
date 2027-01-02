import { describe, expect, it } from "vitest";
import { RetryStorm } from "../../src/engine/retry-storm";
import { Run } from "../../src/engine/run";
import {
  clearanceOutcome,
  SHIFT_CUE_TICK,
  SHIFT_SEED,
  SHIFT_TICKS,
  Shift,
} from "../../src/night-crossing/shift";

describe("clearance trace", () => {
  it("observes a queued retry and late completion without changing simulation or settling twice", () => {
    const control = new Run("retry-storm", "timed", SHIFT_SEED);
    const observed = new Run("retry-storm", "timed", SHIFT_SEED);
    expect(observed.world).toBeInstanceOf(RetryStorm);
    const world = observed.world as RetryStorm;
    const events = world.trackRequest(483);

    observed.step(SHIFT_TICKS);
    control.step(SHIFT_TICKS);

    expect(observed.samples).toEqual(control.samples);
    expect(world.takeFlows()).toEqual(control.world.takeFlows());
    expect(world.slices).toEqual(control.world.slices);
    expect(events[0]).toMatchObject({ request: 483, kind: "arrived" });
    expect(events).toContainEqual(
      expect.objectContaining({ kind: "queued", attempt: 2 }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ kind: "timed-out", attempt: 1 }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ kind: "finished-upstream", attempt: 1, late: true }),
    );
    expect(
      events.filter((event) => event.kind === "answered" || event.kind === "failed"),
    ).toMatchObject([{ kind: "failed" }]);
    expect(() => world.trackRequest(2)).toThrow(RangeError);
  });
});

describe("Night Crossing shift", () => {
  it("anchors the decision cue to a real repeat in the first trace", () => {
    const shift = new Shift();
    shift.setPolicy("shed");
    expect(shift.policy).toBe("open");
    shift.step(SHIFT_CUE_TICK);
    expect(shift.first).toContainEqual(
      expect.objectContaining({ kind: "repeat-scheduled" }),
    );
    expect(clearanceOutcome(shift.first)).toBe("Awaiting reply");
  });

  it("replays the same arrival, choices and promise with the same receipts and traces", () => {
    const shift = new Shift();
    shift.promise();
    shift.step(80);
    shift.setPolicy("budget");
    shift.step(15);
    shift.setPolicy("shed");
    expect(shift.run.world.fixes.has("budget")).toBe(false);
    shift.step(165);
    shift.sendUpdate();
    shift.step(SHIFT_TICKS);
    const readBack = Shift.review(shift.shareHash());
    expect(readBack?.run.actions).toEqual(shift.run.actions);
    expect(readBack?.first).toEqual(shift.first);
    expect(readBack?.second).toEqual(shift.second);
    expect(readBack?.totals()).toEqual(shift.totals());
    expect(readBack?.promisedAt).toBe(0);
    expect(readBack?.updatedAt).toBe(260);
    expect(Shift.review(shift.shareHash().replace("shift=1", "shift=2"))).toBeNull();
  });

  it("lets both interventions clear the resubmitted request while the untreated relay stays backed up", () => {
    const untreated = new Shift();
    untreated.step(SHIFT_TICKS);
    const budget = new Shift();
    budget.step(SHIFT_CUE_TICK);
    budget.setPolicy("budget");
    budget.step(SHIFT_TICKS);
    const shed = new Shift();
    shed.step(SHIFT_CUE_TICK);
    shed.setPolicy("shed");
    shed.step(SHIFT_TICKS);
    expect(untreated.totals()).toMatchObject({
      recoverySecond: null,
      ferry: "Unanswered",
    });
    expect(budget.totals()).toMatchObject({
      refused: 0,
      ferry: "Cleared",
      recoverySecond: expect.any(Number),
    });
    expect(shed.totals()).toMatchObject({
      ferry: "Cleared",
      recoverySecond: expect.any(Number),
    });
    expect(shed.totals().refused).toBeGreaterThan(0);
    expect(budget.totals().repeats).toBeLessThan(shed.totals().repeats);
    expect(shed.second[0]).toEqual(untreated.second[0]);
    expect(budget.second[0]).toEqual(untreated.second[0]);
  });
});
