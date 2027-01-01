// What every scenario shares: the clock, arriving requests, and counting what happened.

import { exponential, type Random, seeded } from "./random";
import { Scheduler, SECOND } from "./scheduler";

export type Health = "ok" | "warn" | "bad" | "off";

export type NodeView = {
  id: string;
  health: Health;
  /** Share of workers or connections in use, 0 to 1. */
  load: number;
  /** Requests or jobs waiting in line. */
  queue: number;
  note: string;
};

export type Flow = { ok: number; retry: number; fail: number };

/** Length of the slices outcomes are counted in. */
export const SLICE = SECOND / 2;

export type Slice = {
  offered: number;
  ok: number;
  failed: number;
  attempts: number;
  latencies: number[];
};

export abstract class World {
  readonly clock = new Scheduler();
  readonly slices: Slice[] = [];
  readonly fixes = new Set<string>();
  readonly dials = new Map<string, number>();
  fault = false;
  failedTotal = 0;
  offeredTotal = 0;
  private flows = new Map<string, Flow>();
  // Separate streams, so that turning a fix on never changes who arrives or when.
  protected readonly arrivals: Random;
  protected readonly service: Random;
  protected readonly choice: Random;

  constructor(
    seed: number,
    /** Requests per second with no fault. The load dial sets it. */
    public load: number,
  ) {
    this.arrivals = seeded(seed);
    this.service = seeded(seed ^ 0x5eed);
    this.choice = seeded(seed ^ 0xc01);
  }

  start(): void {
    this.nextArrival();
  }

  protected rate(): number {
    return this.load;
  }

  private nextArrival(): void {
    const wait = exponential(this.arrivals, SECOND / Math.max(1, this.rate()));
    this.clock.after(wait, () => {
      this.offeredTotal += 1;
      this.slice().offered += 1;
      const began = this.clock.now;
      this.request((ok) => this.record(ok, this.clock.now - began));
      this.nextArrival();
    });
  }

  protected slice(): Slice {
    const index = Math.floor(this.clock.now / SLICE);
    while (this.slices.length <= index) {
      this.slices.push({ offered: 0, ok: 0, failed: 0, attempts: 0, latencies: [] });
    }
    return this.slices[index] as Slice;
  }

  private record(ok: boolean, latency: number): void {
    const slice = this.slice();
    if (ok) {
      slice.ok += 1;
      slice.latencies.push(latency);
    } else {
      slice.failed += 1;
      this.failedTotal += 1;
    }
  }

  /** Counts traffic on one line of the diagram since it was last read. */
  protected flow(edge: string, kind: keyof Flow): void {
    let flow = this.flows.get(edge);
    if (!flow) {
      flow = { ok: 0, retry: 0, fail: 0 };
      this.flows.set(edge, flow);
    }
    flow[kind] += 1;
  }

  takeFlows(): Map<string, Flow> {
    const flows = this.flows;
    this.flows = new Map();
    return flows;
  }

  dial(id: string): number {
    return this.dials.get(id) ?? 0;
  }

  /** Handles one request and calls `done` exactly once. */
  protected abstract request(done: (ok: boolean) => void): void;

  abstract setFault(on: boolean): void;
  /** Applies a change to `fixes` or `dials`. */
  abstract apply(): void;
  abstract nodes(): NodeView[];
}
