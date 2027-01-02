// Client > load balancer > workers in two zones > job queue > primary database.
//
// Each zone has 6 worker slots at about 57 ms a job, so one zone can finish about 105 jobs
// a second and two about 210. The fault kills zone 1 for good and starts a trickle of
// malformed jobs. A malformed job crashes its worker, returns to the queue and does it
// again, for ever, unless a dead-letter queue takes it away.

import { Balancer, type Job, JobQueue } from "./primitives";
import { exponential } from "./random";
import { MS, SECOND } from "./scheduler";
import { type NodeView, World } from "./world";

const SLOTS = 6;
const EXTRA_SLOTS = 6;
const WARM_UP = 15 * SECOND;
const DEADLINE = 1500 * MS;
const POISON_EVERY = 400 * MS;

export class Blackout extends World {
  private readonly balancer = new Balancer(2);
  private readonly jobs = new JobQueue(5000);
  private readonly busy = [0, 0];
  private readonly inHand = [new Set<Job>(), new Set<Job>()];
  private dead = false;
  private extra = 0;
  private warming = false;
  /** Which warm-up is current. Switching autoscaling off cancels the one under way. */
  private warmUp = 0;
  private poisonRunning = false;

  apply(): void {
    this.jobs.maxReceives = this.fixes.has("dlq") ? this.dial("dlq") : 0;
    if (this.fixes.has("autoscale")) {
      if (!this.extra && !this.warming) {
        this.warming = true;
        const order = this.warmUp;
        this.clock.after(WARM_UP, () => {
          if (order !== this.warmUp) return;
          this.warming = false;
          this.extra = EXTRA_SLOTS;
          this.work();
        });
      }
    } else {
      this.extra = 0;
      this.warming = false;
      this.warmUp += 1;
    }
  }

  setFault(on: boolean): void {
    if (on === this.fault) return;
    this.fault = on;
    this.dead = on;
    // A graceful drain notices in one second; plain health checks take ten.
    const notice = this.fixes.has("drain") ? SECOND : 10 * SECOND;
    this.clock.after(notice, () => this.balancer.notice(0, !this.dead));
    if (!on) {
      this.work();
      return;
    }
    // Jobs that zone 1 held come back to the queue. Draining hands them back at once;
    // otherwise they wait out the queue's five-second visibility timeout.
    const held = [...(this.inHand[0] as Set<Job>)];
    (this.inHand[0] as Set<Job>).clear();
    this.busy[0] = 0;
    this.clock.after(this.fixes.has("drain") ? 100 * MS : 5 * SECOND, () => {
      for (const job of held) this.jobs.giveBack(job);
      this.work();
    });
    if (!this.poisonRunning) {
      this.poisonRunning = true;
      this.poison();
    }
  }

  private poison(): void {
    this.clock.after(POISON_EVERY, () => {
      if (!this.fault) {
        this.poisonRunning = false;
        return;
      }
      this.jobs.push({ poison: true, receives: 0, done: null });
      this.work();
      this.poison();
    });
  }

  protected request(done: (ok: boolean) => void): void {
    this.flow("client>lb", "ok");
    let zone = this.balancer.pick();
    let delay = 3 * MS;
    if (this.dead && zone === 0) {
      if (!this.fixes.has("drain")) {
        this.flow("lb>workers", "fail");
        this.clock.after(200 * MS, () => done(false));
        return;
      }
      // Draining retries a refused connection on the other zone.
      zone = 1;
      delay += 20 * MS;
    }
    this.clock.after(delay, () => {
      this.flow("lb>workers", "ok");
      if (
        this.fixes.has("backpressure") &&
        this.jobs.depth >= this.dial("backpressure")
      ) {
        this.flow("workers>queue", "fail");
        done(false);
        return;
      }
      let settled = false;
      const settle = (ok: boolean) => {
        if (settled) return;
        settled = true;
        done(ok);
      };
      if (!this.jobs.push({ poison: false, receives: 0, done: settle })) {
        this.flow("workers>queue", "fail");
        settle(false);
        return;
      }
      this.flow("workers>queue", "ok");
      this.clock.after(DEADLINE, () => settle(false));
      this.work();
    });
  }

  private slots(zone: number): number {
    if (zone === 0) return this.dead ? 0 : SLOTS;
    return SLOTS + this.extra;
  }

  /** Puts every free worker slot to work. */
  private work(): void {
    for (let zone = 0; zone < 2; zone++) {
      while ((this.busy[zone] as number) < this.slots(zone)) {
        const job = this.jobs.pull();
        if (!job) return;
        this.run(zone, job);
      }
    }
  }

  private run(zone: number, job: Job): void {
    const held = this.inHand[zone] as Set<Job>;
    this.busy[zone] = (this.busy[zone] as number) + 1;
    held.add(job);
    this.slice().attempts += 1;
    const time = job.poison
      ? 250 * MS
      : 40 * MS + exponential(this.service, 12 * MS) + 5 * MS;
    this.clock.after(time, () => {
      // The zone died under this job; setFault has already taken it back.
      if (!held.delete(job)) return;
      this.busy[zone] = (this.busy[zone] as number) - 1;
      if (job.poison) {
        this.flow("queue>db", "fail");
        this.clock.after(SECOND, () => {
          this.jobs.giveBack(job);
          this.work();
        });
      } else {
        this.flow("queue>db", job.receives > 1 ? "retry" : "ok");
        job.done?.(true);
      }
      this.work();
    });
  }

  nodes(): NodeView[] {
    const total = this.slots(0) + this.slots(1);
    const working = (this.busy[0] as number) + (this.busy[1] as number);
    const depth = this.jobs.depth;
    return [
      { id: "client", health: "ok", load: 0, queue: 0, note: `${this.load} req/s` },
      {
        id: "lb",
        health: "ok",
        load: 0,
        queue: 0,
        note: this.dead ? "1 zone up" : "2 zones",
      },
      {
        id: "az1",
        health: this.dead ? "off" : "ok",
        load: this.dead ? 0 : (this.busy[0] as number) / SLOTS,
        queue: 0,
        note: "zone 1",
      },
      {
        id: "az2",
        health: total && working / total > 0.95 && depth > 20 ? "warn" : "ok",
        load: (this.busy[1] as number) / this.slots(1),
        queue: 0,
        note: this.extra ? "zone 2 +6" : this.warming ? "warming up" : "zone 2",
      },
      {
        id: "queue",
        health: depth > 100 ? "bad" : depth > 20 ? "warn" : "ok",
        load: 0,
        queue: depth,
        note: this.jobs.deadLettered
          ? `${this.jobs.deadLettered} set aside`
          : `${depth} waiting`,
      },
      { id: "db", health: "ok", load: 0, queue: 0, note: "writes" },
    ];
  }
}
