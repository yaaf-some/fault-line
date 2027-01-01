// The building blocks the three scenarios are wired from: client, CDN and cache (Cache),
// load balancer (Balancer), service (Pool with timeouts, RetryBudget and Breaker), queue
// (JobQueue), database (Pool with contention) and upstream (Pool with injected latency).

import { SECOND } from "./scheduler";

/** A bounded set of workers or connections with a bounded first-come line behind it. */
export class Pool {
  busy = 0;
  private line: (() => void)[] = [];
  private head = 0;

  constructor(
    public capacity: number,
    public maxWaiting: number,
  ) {}

  get waiting(): number {
    return this.line.length - this.head;
  }

  /** Starts now, joins the line, or returns false when the line is full. */
  enter(start: () => void): boolean {
    if (this.busy < this.capacity && this.waiting === 0) {
      this.busy += 1;
      start();
      return true;
    }
    if (this.waiting >= this.maxWaiting) return false;
    this.line.push(start);
    return true;
  }

  leave(): void {
    this.busy -= 1;
    this.fill();
  }

  resize(capacity: number): void {
    this.capacity = capacity;
    this.fill();
  }

  private filling = false;

  private fill(): void {
    // A started job may leave at once; the loop below then picks the next one up.
    if (this.filling) return;
    this.filling = true;
    while (this.busy < this.capacity && this.waiting > 0) {
      const next = this.line[this.head] as () => void;
      this.head += 1;
      if (this.head > 1024 && this.head * 2 > this.line.length) {
        this.line = this.line.slice(this.head);
        this.head = 0;
      }
      this.busy += 1;
      next();
    }
    this.filling = false;
  }
}

/** Retries may add at most `ratio` of the request count, with a small saved allowance. */
export class RetryBudget {
  private tokens = 0;

  constructor(
    public ratio: number,
    private most = 10,
  ) {}

  request(): void {
    this.tokens = Math.min(this.most, this.tokens + this.ratio);
  }

  take(): boolean {
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

export type BreakerState = "closed" | "open" | "half-open";

/** Stops calling a dependency whose recent calls mostly fail, then probes it. */
export class Breaker {
  state: BreakerState = "closed";
  private openedAt = 0;
  private results: { at: number; ok: boolean }[] = [];
  private probes = 0;
  private probesOk = 0;
  private probesDone = 0;

  constructor(
    public threshold: number,
    private cooldown = 2 * SECOND,
    private window = 2 * SECOND,
    private minimum = 20,
    private probeCount = 10,
  ) {}

  allow(now: number): boolean {
    if (this.state === "open") {
      if (now - this.openedAt < this.cooldown) return false;
      this.state = "half-open";
      this.probes = 0;
      this.probesOk = 0;
      this.probesDone = 0;
    }
    if (this.state === "half-open") {
      if (this.probes >= this.probeCount) return false;
      this.probes += 1;
    }
    return true;
  }

  record(now: number, ok: boolean): void {
    if (this.state === "open") return;
    if (this.state === "half-open") {
      this.probesDone += 1;
      if (ok) this.probesOk += 1;
      const needed = Math.ceil(this.probeCount * (1 - this.threshold));
      if (this.probesDone - this.probesOk > this.probeCount - needed) this.open(now);
      else if (this.probesOk >= needed) {
        this.state = "closed";
        this.results = [];
      }
      return;
    }
    this.results.push({ at: now, ok });
    while (this.results.length && now - (this.results[0]?.at ?? now) > this.window) {
      this.results.shift();
    }
    if (this.results.length < this.minimum) return;
    const failed = this.results.reduce((n, r) => n + (r.ok ? 0 : 1), 0);
    if (failed / this.results.length >= this.threshold) this.open(now);
  }

  private open(now: number): void {
    this.state = "open";
    this.openedAt = now;
    this.results = [];
  }
}

export type Lookup = "fresh" | "stale" | "miss";

/** A key-value cache with a time to live and an optional stale window. */
export class Cache {
  private entries = new Map<number, { freshUntil: number; staleUntil: number }>();

  constructor(
    private ttl: number,
    private staleFor: number,
  ) {}

  lookup(key: number, now: number): Lookup {
    const entry = this.entries.get(key);
    if (!entry) return "miss";
    if (now < entry.freshUntil) return "fresh";
    return now < entry.staleUntil ? "stale" : "miss";
  }

  set(key: number, now: number): void {
    this.entries.set(key, {
      freshUntil: now + this.ttl,
      staleUntil: now + this.ttl + this.staleFor,
    });
  }

  /** Every entry reaches the end of its time to live at once. Stale copies remain. */
  expireAll(now: number): void {
    for (const entry of this.entries.values()) {
      entry.freshUntil = Math.min(entry.freshUntil, now);
    }
  }
}

/** Latency multiplier of a database as active queries approach and pass its capacity. */
export function contention(active: number, capacity: number): number {
  const over = Math.max(0, active / capacity - 0.8);
  return Math.min(40, 1 + 8 * over * over);
}

export type Job = {
  poison: boolean;
  receives: number;
  done: ((ok: boolean) => void) | null;
};

/** A first-in queue with a depth limit and an optional dead-letter queue. */
export class JobQueue {
  private jobs: Job[] = [];
  private head = 0;
  deadLettered = 0;
  /** Zero means there is no dead-letter queue: a failing job returns for ever. */
  maxReceives = 0;

  constructor(private maxDepth: number) {}

  get depth(): number {
    return this.jobs.length - this.head;
  }

  push(job: Job): boolean {
    if (this.depth >= this.maxDepth) return false;
    this.jobs.push(job);
    return true;
  }

  pull(): Job | undefined {
    if (this.head >= this.jobs.length) return undefined;
    const job = this.jobs[this.head] as Job;
    this.head += 1;
    if (this.head > 1024 && this.head * 2 > this.jobs.length) {
      this.jobs = this.jobs.slice(this.head);
      this.head = 0;
    }
    job.receives += 1;
    return job;
  }

  /**
   * Takes back a job that was not finished. Returns false if it was dead-lettered.
   * The depth limit does not apply: a job already accepted is never dropped.
   */
  giveBack(job: Job): boolean {
    if (this.maxReceives > 0 && job.receives >= this.maxReceives) {
      this.deadLettered += 1;
      return false;
    }
    this.jobs.push(job);
    return true;
  }
}

/** Shares requests among zones it believes healthy. It learns of a failure late. */
export class Balancer {
  private believed: boolean[];
  private next = 0;

  constructor(zones: number) {
    this.believed = Array.from({ length: zones }, () => true);
  }

  /** Called when a health check has noticed a change. */
  notice(zone: number, healthy: boolean): void {
    this.believed[zone] = healthy;
  }

  pick(): number {
    for (let i = 0; i < this.believed.length; i++) {
      const zone = this.next % this.believed.length;
      this.next += 1;
      if (this.believed[zone]) return zone;
    }
    return 0;
  }
}
