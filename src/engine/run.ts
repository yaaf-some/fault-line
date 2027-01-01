// A run is a seed, a mode and a list of actions, each stamped with the tick it happened on.
// The same three things always produce the same run, which is what makes rewind, replay
// and shared links possible.

import { SCENARIOS, type Scenario, type ScenarioId } from "./scenarios";
import { MS, SECOND } from "./scheduler";
import { SLICE, type World } from "./world";

/** Changes when a change to the engine would alter the outcome of an old link. */
export const ENGINE_VERSION = 2;

export const TICK = 100 * MS;
export const TICKS_PER_SECOND = 10;
export const TIMED_SECONDS = 60;
/** The last seconds of a timed run, over which recovery is graded. */
export const GRADED_SECONDS = 15;

export type Mode = "sandbox" | "timed";

export type Action = { tick: number } & (
  | { type: "fault"; on: boolean }
  | { type: "fix"; id: string; on: boolean }
  | { type: "dial"; id: string; value: number }
  | { type: "load"; value: number }
);

/** An action before it is stamped with a tick. */
export type Change = Action extends infer A
  ? A extends Action
    ? Omit<A, "tick">
    : never
  : never;

export type Sample = {
  second: number;
  /** 99th percentile latency of successful requests, in ms; null with none. */
  p99: number | null;
  ok: number;
  failed: number;
  /** Calls made to the component under pressure, per second. */
  attempts: number;
  offered: number;
  failedTotal: number;
  fault: boolean;
  queue: number;
};

export type Grade = "S" | "A" | "C" | "F";

export type Result = {
  p99: number | null;
  failed: number;
  cost: number;
  met: { p99: boolean; budget: boolean; cost: boolean };
  grade: Grade;
};

export function percentile(values: number[], share: number): number | null {
  if (!values.length) return null;
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] as number;
}

/** The share of finished requests that were answered. Ones still in flight don't count. */
export function served(s: Pick<Sample, "ok" | "failed" | "offered">): number {
  const finished = s.ok + s.failed;
  if (finished === 0) return s.offered ? 0 : 1;
  return s.ok / finished;
}

export class Run {
  readonly scenario: Scenario;
  readonly world: World;
  readonly actions: Action[] = [];
  readonly samples: Sample[] = [];
  tick = 0;
  private scripted: Action[];
  private next = 0;
  /** Each tick's hourly price, added up: what the run is billed for. */
  private spent = 0;

  constructor(
    readonly id: ScenarioId,
    readonly mode: Mode,
    readonly seed: number,
    /** Actions to replay, in tick order. */
    replay: Action[] = [],
  ) {
    this.scenario = SCENARIOS[id];
    this.world = this.scenario.build(seed, this.scenario.load.value);
    for (const fix of this.scenario.fixes) {
      if (fix.dial) this.world.dials.set(fix.id, fix.dial.value);
    }
    this.world.apply();
    this.scripted = [...replay];
    if (mode === "timed") {
      const { faultFrom, faultUntil } = this.scenario;
      this.scripted.push({
        tick: faultFrom * TICKS_PER_SECOND,
        type: "fault",
        on: true,
      });
      if (faultUntil !== null) {
        this.scripted.push({
          tick: faultUntil * TICKS_PER_SECOND,
          type: "fault",
          on: false,
        });
      }
      this.scripted.sort((a, b) => a.tick - b.tick);
    }
    this.world.start();
  }

  get seconds(): number {
    return this.tick / TICKS_PER_SECOND;
  }

  get over(): boolean {
    return this.mode === "timed" && this.seconds >= TIMED_SECONDS;
  }

  /** A change made now by the visitor. */
  act(action: Change): void {
    if (this.over) return;
    // In a timed run the fault belongs to the script.
    if (this.mode === "timed" && (action.type === "fault" || action.type === "load")) {
      return;
    }
    // A visitor who touches the fault takes it over from any scripted opening.
    if (action.type === "fault") {
      this.scripted = this.scripted.filter((a, i) => i < this.next || a.type !== "fault");
    }
    const stamped = { ...action, tick: this.tick } as Action;
    this.actions.push(stamped);
    this.perform(stamped);
  }

  private perform(action: Action): void {
    const world = this.world;
    switch (action.type) {
      case "fault":
        world.setFault(action.on);
        return;
      case "load":
        world.load = action.value;
        return;
      case "fix":
        if (action.on) world.fixes.add(action.id);
        else world.fixes.delete(action.id);
        break;
      case "dial":
        world.dials.set(action.id, action.value);
        break;
    }
    world.apply();
  }

  /** Replayed and scripted actions that have not happened yet. */
  get pending(): Action[] {
    // A timed run adds its own fault again, so it is never part of what gets carried over.
    return this.scripted
      .slice(this.next)
      .filter((a) => this.mode !== "timed" || a.type !== "fault");
  }

  /** Performs the replayed actions stamped with the current tick or earlier. */
  due(): void {
    while (
      this.next < this.scripted.length &&
      (this.scripted[this.next] as Action).tick <= this.tick
    ) {
      const action = this.scripted[this.next] as Action;
      this.next += 1;
      // Replayed actions become part of this run, so a replay can be shared again.
      const fromScript = this.mode === "timed" && action.type === "fault";
      if (!fromScript) this.actions.push(action);
      this.perform(action);
    }
  }

  /** Advances by whole ticks of 100 ms of simulated time. */
  step(ticks = 1): void {
    for (let i = 0; i < ticks && !this.over; i++) {
      this.due();
      this.spent += this.cost;
      this.tick += 1;
      this.world.clock.advance(this.tick * TICK);
      if ((this.tick * TICK) % SLICE === 0) this.sample();
    }
  }

  private sample(): void {
    const index = (this.tick * TICK) / SLICE - 1;
    const recent = this.world.slices.slice(Math.max(0, index - 3), index + 1);
    const spanned = (recent.length * SLICE) / SECOND || 1;
    const sum = (key: "ok" | "failed" | "attempts" | "offered") =>
      recent.reduce((total, slice) => total + slice[key], 0) / spanned;
    const p99 = percentile(
      recent.flatMap((slice) => slice.latencies),
      0.99,
    );
    this.samples.push({
      second: this.seconds,
      p99: p99 === null ? null : p99 / MS,
      ok: sum("ok"),
      failed: sum("failed"),
      attempts: sum("attempts"),
      offered: sum("offered"),
      failedTotal: this.world.failedTotal,
      fault: this.world.fault,
      queue: this.world.nodes().reduce((n, node) => Math.max(n, node.queue), 0),
    });
  }

  get cost(): number {
    return this.scenario.fixes.reduce(
      (total, fix) => total + (this.world.fixes.has(fix.id) ? fix.price : 0),
      this.scenario.basePrice,
    );
  }

  get budgetLeft(): number {
    return Math.max(0, 1 - this.world.failedTotal / this.scenario.targets.budget);
  }

  /** The score of a timed run, over its last seconds for latency. */
  result(): Result {
    const first = Math.floor(((TIMED_SECONDS - GRADED_SECONDS) * SECOND) / SLICE);
    const graded = this.world.slices.slice(first, (TIMED_SECONDS * SECOND) / SLICE);
    const latencies = graded.flatMap((slice) => slice.latencies);
    const failed = graded.reduce((n, slice) => n + slice.failed, 0);
    // A request that failed never answered, so it counts as slower than any that did.
    const lost = new Array<number>(failed).fill(Number.POSITIVE_INFINITY);
    const raw = percentile(latencies.concat(lost), 0.99);
    const p99 = raw === null || raw === Number.POSITIVE_INFINITY ? null : raw / MS;
    // The average over the run, so that a part cannot be unpaid by switching it off late.
    const cost = this.tick ? Math.round((this.spent / this.tick) * 10) / 10 : this.cost;
    const { targets } = this.scenario;
    const met = {
      p99: p99 !== null && p99 < targets.p99,
      budget: this.world.failedTotal < targets.budget,
      cost: cost <= targets.cost,
    };
    const count = [met.p99, met.budget, met.cost].filter(Boolean).length;
    // The top grade asks for more than getting by: a design that fails far fewer requests.
    const grade: Grade =
      count === 3
        ? this.world.failedTotal <= targets.ace
          ? "S"
          : "A"
        : count === 2 && (met.p99 || met.budget)
          ? "C"
          : "F";
    return { p99, failed: this.world.failedTotal, cost, met, grade };
  }
}

/** A whole timed run with the given fixes snapped in before the fault. */
export function simulate(
  id: ScenarioId,
  fixes: string[],
  seed = 1,
): { run: Run; result: Result } {
  const run = new Run(
    id,
    "timed",
    seed,
    fixes.map((fix) => ({ tick: 0, type: "fix", id: fix, on: true })),
  );
  run.step(TIMED_SECONDS * TICKS_PER_SECOND);
  return { run, result: run.result() };
}
