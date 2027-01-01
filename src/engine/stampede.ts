// Client > CDN > catalog API > Redis > primary database.
//
// A catalog query costs the database about 120 ms. The two caches absorb almost all
// traffic. The fault is a viral spike (eighteen times the load, mostly on products nothing
// has cached) at the moment the cached copies expire, so hundreds of identical misses reach
// the database together. Past its capacity the database slows, queries outlive the API's
// timeout, their results are thrown away, the cache stays empty and the misses keep coming.

import { Cache, contention, Pool } from "./primitives";
import { exponential, seeded } from "./random";
import { MS, SECOND } from "./scheduler";
import { type NodeView, World } from "./world";

const KEYS = 200;
const API_WORKERS = 600;
const API_TIMEOUT = 800 * MS;
const DB_CAPACITY = 60;
const DB_UNCAPPED = 2000;
const SPIKE = 18;
// During the spike most views are of products that just went viral: nothing cached them.
const NEW_KEYS = 80;
const NEW_SHARE = 0.6;

// Popularity follows 1 / rank: a few products get most of the views.
const POPULARITY: number[] = [];
{
  let sum = 0;
  for (let rank = 1; rank <= KEYS; rank++) {
    sum += 1 / rank;
    POPULARITY.push(sum);
  }
}

export class Stampede extends World {
  private readonly cdn = new Cache(3 * SECOND, 30 * SECOND);
  private readonly redis = new Cache(8 * SECOND, 30 * SECOND);
  private readonly api = new Pool(API_WORKERS, 600);
  private readonly db = new Pool(DB_UNCAPPED, 500);
  private readonly flights = new Map<number, ((ok: boolean) => void)[]>();
  private readonly refreshing = new Set<number>();
  private readonly keys;
  private spikes = 0;
  staleServed = 0;

  constructor(seed: number, load: number) {
    super(seed, load);
    this.keys = seeded(seed ^ 0x4e75);
    // The caches start warm, as they would on a site that has been running.
    for (let key = 0; key < KEYS; key++) {
      this.redis.set(key, -this.keys() * 7 * SECOND);
      this.cdn.set(key, -this.keys() * 2 * SECOND);
    }
  }

  protected override rate(): number {
    return this.fault ? this.load * SPIKE : this.load;
  }

  apply(): void {
    this.db.resize(this.fixes.has("cap") ? this.dial("cap") : DB_UNCAPPED);
  }

  setFault(on: boolean): void {
    if (on && !this.fault) {
      this.cdn.expireAll(this.clock.now);
      this.redis.expireAll(this.clock.now);
      this.spikes += 1;
    }
    this.fault = on;
  }

  private key(): number {
    if (this.fault && this.keys() < NEW_SHARE) {
      return this.spikes * KEYS + Math.floor(this.keys() * NEW_KEYS);
    }
    const target = this.keys() * (POPULARITY[KEYS - 1] as number);
    let low = 0;
    let high = KEYS - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((POPULARITY[middle] as number) < target) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  protected request(done: (ok: boolean) => void): void {
    const key = this.key();
    this.flow("client>cdn", "ok");
    const found = this.cdn.lookup(key, this.clock.now);
    if (found === "fresh") {
      this.clock.after(8 * MS, () => done(true));
      return;
    }
    if (found === "stale" && this.fixes.has("swr")) {
      this.staleServed += 1;
      this.clock.after(8 * MS, () => done(true));
      this.refresh(key);
      return;
    }
    this.flow("cdn>api", "ok");
    const entered = this.api.enter(() => {
      let settled = false;
      const leave = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this.api.leave();
        if (ok) this.cdn.set(key, this.clock.now);
        done(ok);
      };
      this.clock.after(API_TIMEOUT, () => leave(false));
      this.read(key, leave);
    });
    if (!entered) {
      this.flow("cdn>api", "fail");
      done(false);
    }
  }

  private read(key: number, done: (ok: boolean) => void): void {
    this.clock.after(2 * MS, () => {
      this.flow("api>redis", "ok");
      const found = this.redis.lookup(key, this.clock.now);
      if (found === "fresh") {
        done(true);
        return;
      }
      if (found === "stale" && this.fixes.has("swr")) {
        this.staleServed += 1;
        done(true);
        this.refresh(key);
        return;
      }
      this.fetch(key, done);
    });
  }

  /** Asks the database, once per key at a time when requests are coalesced. */
  private fetch(key: number, done: (ok: boolean) => void): void {
    if (!this.fixes.has("singleflight")) {
      this.query(key, done);
      return;
    }
    const waiting = this.flights.get(key);
    if (waiting) {
      waiting.push(done);
      return;
    }
    const flight = [done];
    this.flights.set(key, flight);
    this.query(key, (ok) => {
      this.flights.delete(key);
      for (const waiter of flight) waiter(ok);
    });
  }

  /** Fetches a newer copy in the background, once per key at a time. */
  private refresh(key: number): void {
    if (this.refreshing.has(key) || this.flights.has(key)) return;
    if (this.redis.lookup(key, this.clock.now) === "fresh") {
      this.cdn.set(key, this.clock.now);
      return;
    }
    this.refreshing.add(key);
    this.fetch(key, (ok) => {
      this.refreshing.delete(key);
      if (ok) this.cdn.set(key, this.clock.now);
    });
  }

  private query(key: number, done: (ok: boolean) => void): void {
    this.slice().attempts += 1;
    const asked = this.clock.now;
    const accepted = this.db.enter(() => {
      // A capped pool drops a request that waited past its caller's deadline instead of
      // running a query nobody will read.
      if (this.fixes.has("cap") && this.clock.now - asked > API_TIMEOUT) {
        this.db.leave();
        done(false);
        return;
      }
      const capacity = this.fixes.has("replica") ? 2 * DB_CAPACITY : DB_CAPACITY;
      const time = 110 * MS + exponential(this.service, 12 * MS);
      this.clock.after(time * contention(this.db.busy, capacity), () => {
        this.db.leave();
        // A query whose caller gave up is wasted work: nobody fills the cache with it.
        const inTime = this.clock.now - asked <= API_TIMEOUT;
        if (inTime) this.redis.set(key, this.clock.now);
        this.flow("redis>db", inTime ? "ok" : "fail");
        done(inTime);
      });
    });
    if (!accepted) {
      this.flow("redis>db", "fail");
      done(false);
    }
  }

  nodes(): NodeView[] {
    const capacity = this.fixes.has("replica") ? 2 * DB_CAPACITY : DB_CAPACITY;
    const pressure = this.db.busy / capacity;
    const workers = this.api.busy / API_WORKERS;
    return [
      { id: "client", health: "ok", load: 0, queue: 0, note: `${this.rate()} req/s` },
      {
        id: "cdn",
        health: this.fault ? "warn" : "ok",
        load: 0,
        queue: 0,
        note: this.fixes.has("swr") ? "serves stale" : "3 s copies",
      },
      {
        id: "api",
        health: workers > 0.9 ? "bad" : workers > 0.4 ? "warn" : "ok",
        load: workers,
        queue: this.api.waiting,
        note: `${this.api.busy} busy`,
      },
      {
        id: "redis",
        health: pressure > 1 ? "warn" : "ok",
        load: 0,
        queue: this.flights.size,
        note: this.fixes.has("singleflight") ? "1 per key" : "8 s copies",
      },
      {
        id: "db",
        health: pressure > 1.2 ? "bad" : pressure > 0.8 ? "warn" : "ok",
        load: Math.min(1, pressure),
        queue: Math.max(this.db.waiting, this.db.busy - capacity, 0),
        note: `${this.db.busy} ${this.fixes.has("replica") ? "on 2 DBs" : "queries"}`,
      },
    ];
  }
}
