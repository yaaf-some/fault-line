import { describe, expect, test } from "vitest";
import { Pool } from "../../src/engine/primitives";
import { exponential, ln, seeded } from "../../src/engine/random";
import { type Action, Run, type Sample } from "../../src/engine/run";
import { Scheduler, SECOND } from "../../src/engine/scheduler";

/** Payments are slow from second 5 to second 25, then healthy again. */
const outage: Action[] = [
  { tick: 50, type: "fault", on: true },
  { tick: 250, type: "fault", on: false },
];

function storm(seconds: number, actions: Action[] = [], seed = 1): Run {
  const run = new Run("retry-storm", "sandbox", seed, [...outage, ...actions]);
  run.step(seconds * 10);
  return run;
}

const between = (run: Run, from: number, to: number): Sample[] =>
  run.samples.filter((s) => s.second > from && s.second <= to);
const mean = (samples: Sample[], of: (s: Sample) => number): number =>
  samples.reduce((n, s) => n + of(s), 0) / samples.length;
const successShare = (samples: Sample[]): number =>
  mean(samples, (s) => s.ok) / mean(samples, (s) => s.offered);
const load = (value: number): Action => ({ tick: 0, type: "load", value });
const fix = (id: string): Action => ({ tick: 0, type: "fix", id, on: true });

describe("the queueing model", () => {
  test("a worker pool matches the Erlang C formula and Little's law", () => {
    const [arrivalRate, serviceRate, workers] = [80, 10, 10];
    const clock = new Scheduler();
    const pool = new Pool(workers, Number.MAX_SAFE_INTEGER);
    const random = seeded(7);
    let waited = 0;
    let stayed = 0;
    let served = 0;
    const arrive = () => {
      const arrived = clock.now;
      pool.enter(() => {
        waited += clock.now - arrived;
        clock.after(exponential(random, SECOND / serviceRate), () => {
          stayed += clock.now - arrived;
          served += 1;
          pool.leave();
        });
      });
      clock.after(exponential(random, SECOND / arrivalRate), arrive);
    };
    arrive();
    let inside = 0;
    let looks = 0;
    const look = () => {
      inside += pool.busy + pool.waiting;
      looks += 1;
      clock.after(10_000, look);
    };
    look();
    clock.advance(4000 * SECOND);

    const offered = arrivalRate / serviceRate;
    let term = 1;
    let sum = 1;
    for (let k = 1; k < workers; k++) {
      term *= offered / k;
      sum += term;
    }
    const last = (term * offered) / workers / (1 - offered / workers);
    const waiting = last / (sum + last);
    const expectedWait = waiting / (workers * serviceRate - arrivalRate);
    const meanWait = waited / served / SECOND;
    expect(Math.abs(meanWait / expectedWait - 1)).toBeLessThan(0.05);
    // Little's law: number inside = arrival rate * time inside.
    const meanInside = inside / looks;
    expect(
      Math.abs(meanInside / (arrivalRate * (stayed / served / SECOND)) - 1),
    ).toBeLessThan(0.02);
  });

  test("the portable logarithm agrees with Math.log", () => {
    for (const x of [1e-9, 0.001, 0.2, 0.9999, 1, 1.5, 2, 3.7, 1000]) {
      expect(ln(x)).toBeCloseTo(Math.log(x), 12);
    }
  });
});

describe("the retry storm", () => {
  test("naive retries multiply the calls and most requests fail", () => {
    const run = storm(20);
    const late = between(run, 12, 20);
    expect(mean(late, (s) => s.attempts) / mean(late, (s) => s.offered)).toBeGreaterThan(
      3,
    );
    expect(successShare(late)).toBeLessThan(0.5);
  });

  test("at high load the system stays down a minute after the fault has cleared", () => {
    const run = storm(85);
    expect(successShare(between(run, 55, 85))).toBeLessThan(0.05);
  });

  test("at low load the same fault recovers on its own", () => {
    const run = storm(85, [load(40)]);
    expect(successShare(between(run, 55, 85))).toBeGreaterThan(0.95);
  });

  test("backoff alone does not save it", () => {
    const run = storm(85, [fix("backoff")]);
    expect(successShare(between(run, 55, 85))).toBeLessThan(0.05);
  });

  test("a circuit breaker with jitter keeps checkout below 85% and recovers", () => {
    const run = new Run("retry-storm", "sandbox", 1, [
      fix("backoff"),
      fix("breaker"),
      ...outage,
    ]);
    let busiest = 0;
    for (let tick = 0; tick < 450; tick++) {
      run.step();
      const checkout = run.world.nodes().find((node) => node.id === "checkout");
      busiest = Math.max(busiest, checkout?.load ?? 0);
    }
    expect(busiest).toBeLessThan(0.85);
    expect(successShare(between(run, 40, 45))).toBeGreaterThan(0.95);
  });
});

describe("determinism", () => {
  test("the same seed and actions give the same run", () => {
    expect(storm(30, [fix("shed")]).samples).toEqual(storm(30, [fix("shed")]).samples);
  });

  test("a fix never changes who arrives, so runs can be laid over each other", () => {
    const offered = (run: Run) => run.samples.map((s) => s.offered);
    expect(offered(storm(30, [fix("breaker")]))).toEqual(offered(storm(30)));
  });

  test("replaying the recorded actions reproduces the run", () => {
    const live = new Run("stampede", "sandbox", 9);
    live.step(40);
    live.act({ type: "fault", on: true });
    live.step(37);
    live.act({ type: "fix", id: "singleflight", on: true });
    live.step(100);
    const again = new Run("stampede", "sandbox", 9, live.actions);
    again.step(live.tick);
    expect(again.samples).toEqual(live.samples);
    expect(again.actions).toEqual(live.actions);
  });
});
