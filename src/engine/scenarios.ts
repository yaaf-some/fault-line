// The three locked scenarios: what is on screen, which fixes can be snapped in, what they
// cost, what they give up, and what counts as winning. The prices are invented.

import { Blackout } from "./blackout";
import { RetryStorm } from "./retry-storm";
import { Stampede } from "./stampede";
import type { World } from "./world";

export type ScenarioId = "retry-storm" | "stampede" | "blackout";

export type Dial = {
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
};

export type Fix = {
  id: string;
  name: string;
  does: string;
  /** What it gives up. Every fix has a downside. */
  costs: string;
  price: number;
  dial?: Dial;
};

export type Node = { id: string; name: string; col: number; row: number };

export type Scenario = {
  id: ScenarioId;
  number: string;
  name: string;
  fault: { button: string; armed: string; detail: string };
  /** What this model assumes or has not measured. On screen, never behind a click. */
  unproven: string;
  /** What the visitor saw, in one line, shown when a run is lost. */
  lesson: string;
  /** The same for a run that meets every goal. */
  win: string;
  /** Seconds after a timed run starts at which the fault begins and ends. */
  faultFrom: number;
  faultUntil: number | null;
  load: Dial;
  fixes: Fix[];
  nodes: Node[];
  edges: [string, string][];
  /** Hourly price of the design with no fix. */
  basePrice: number;
  /** `ace`: at most this many failed requests for the top grade. */
  targets: { p99: number; budget: number; cost: number; ace: number };
  build: (seed: number, load: number) => World;
};

const load = (value: number, min: number, max: number): Dial => ({
  label: "Traffic",
  unit: "req/s",
  min,
  max,
  step: 5,
  value,
});

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  "retry-storm": {
    id: "retry-storm",
    number: "01",
    name: "Retry storm",
    fault: {
      button: "Slow payments",
      armed: "Payments slow",
      detail: "The payment service takes 900 ms instead of 80 ms.",
    },
    unproven:
      "Payments here finish work that checkout has already given up on. A service that cancels that work could recover by itself.",
    lesson:
      "The slowdown ended, but your own retries kept the system down. Engineers call this a metastable failure.",
    win: "Retries did not pile up into more load, so the system came back when payments did.",
    faultFrom: 5,
    faultUntil: 25,
    load: load(100, 20, 200),
    fixes: [
      {
        id: "backoff",
        name: "Backoff with jitter",
        does: "Waits a random, growing time before each retry.",
        costs: "Spreads retries out, but sends just as many.",
        price: 1,
        dial: {
          label: "First wait",
          unit: "ms",
          min: 20,
          max: 1000,
          step: 10,
          value: 200,
        },
      },
      {
        id: "budget",
        name: "Retry budget",
        does: "At most 3 tries, and retries limited to a share of requests.",
        costs: "Some requests that one more try would have saved now fail.",
        price: 1,
        dial: {
          label: "Retry share",
          unit: "%",
          min: 1,
          max: 100,
          step: 1,
          value: 10,
        },
      },
      {
        id: "breaker",
        name: "Circuit breaker",
        does: "Stops calling payments while most calls fail, then probes.",
        costs: "Fails requests at once while open, including some that would work.",
        price: 2,
        dial: {
          label: "Opens at",
          unit: "% failed",
          min: 10,
          max: 95,
          step: 5,
          value: 50,
        },
      },
      {
        id: "timeout",
        name: "Payment timeout",
        does: "Sets how long checkout waits for a payment (600 ms without this).",
        costs: "Too short and healthy calls are retried. Too long and calls pile up.",
        price: 1,
        dial: {
          label: "Give up after",
          unit: "ms",
          min: 60,
          max: 1500,
          step: 10,
          value: 300,
        },
      },
      {
        id: "shed",
        name: "Load shedding",
        does: "Caps how many payments checkout waits on at once, and refuses the rest.",
        costs: "Refused requests are errors. A low cap refuses good traffic.",
        price: 1,
        dial: { label: "Cap", unit: "calls", min: 2, max: 200, step: 1, value: 30 },
      },
    ],
    nodes: [
      { id: "client", name: "Client", col: 0, row: 1 },
      { id: "gateway", name: "API gateway", col: 1, row: 1 },
      { id: "checkout", name: "Checkout", col: 2, row: 1 },
      { id: "payment", name: "Payments", col: 3, row: 1 },
    ],
    edges: [
      ["client", "gateway"],
      ["gateway", "checkout"],
      ["checkout", "payment"],
    ],
    basePrice: 14,
    targets: { p99: 350, budget: 3600, cost: 18, ace: 1850 },
    build: (seed, rps) => new RetryStorm(seed, rps),
  },
  stampede: {
    id: "stampede",
    number: "02",
    name: "Cache stampede",
    fault: {
      button: "Go viral",
      armed: "Viral spike",
      detail:
        "Eighteen times the traffic, mostly for new products, as cached copies expire.",
    },
    unproven:
      "How the database slows under load is a formula not measured from a real one, and it may be far harsher than yours.",
    lesson:
      "Hundreds of identical misses asked the database the same question at once. This is a cache stampede.",
    win: "The database was not buried in queries it could never finish in time, so the caches filled again.",
    faultFrom: 5,
    faultUntil: 25,
    load: load(150, 20, 300),
    fixes: [
      {
        id: "singleflight",
        name: "Request coalescing",
        does: "One fetch per key; everyone else waits for its answer.",
        costs: "If that one fetch fails, everyone waiting on it fails.",
        price: 1,
      },
      {
        id: "swr",
        name: "Serve stale, refresh behind",
        does: "Answers with the old copy while one request fetches a new one.",
        costs: "Visitors can see catalog data up to 30 s old.",
        price: 2,
      },
      {
        id: "cap",
        name: "Connection cap",
        does: "Limits queries running at once, and drops those that waited too long.",
        costs: "Extra queries wait in line and can time out.",
        price: 1,
        dial: {
          label: "Connections",
          unit: "",
          min: 5,
          max: 300,
          step: 5,
          value: 50,
        },
      },
      {
        id: "replica",
        name: "Read replica",
        does: "Doubles what the database can do at once.",
        costs: "Adds $14 an hour, and reads can lag behind writes.",
        price: 14,
      },
    ],
    nodes: [
      { id: "client", name: "Client", col: 0, row: 1 },
      { id: "cdn", name: "CDN", col: 1, row: 1 },
      { id: "api", name: "Catalog API", col: 2, row: 1 },
      { id: "redis", name: "Redis", col: 3, row: 1 },
      { id: "db", name: "Database", col: 4, row: 1 },
    ],
    edges: [
      ["client", "cdn"],
      ["cdn", "api"],
      ["api", "redis"],
      ["redis", "db"],
    ],
    basePrice: 14,
    targets: { p99: 200, budget: 9000, cost: 30, ace: 450 },
    build: (seed, rps) => new Stampede(seed, rps),
  },
  blackout: {
    id: "blackout",
    number: "03",
    name: "Zone blackout",
    fault: {
      button: "Kill zone 1",
      armed: "Zone 1 down",
      detail: "Half the workers vanish and malformed jobs start arriving.",
    },
    unproven: "This scenario has not been checked against real running software.",
    lesson:
      "Half the capacity left and broken jobs looped for ever, so healthy work starved behind them.",
    win: "Broken jobs were set aside instead of looping, so the zone that was left kept up with real work.",
    faultFrom: 5,
    faultUntil: null,
    load: load(130, 40, 220),
    fixes: [
      {
        id: "dlq",
        name: "Dead-letter queue",
        does: "Sets a job aside after it has failed a few times.",
        costs: "Someone has to look at what was set aside.",
        price: 1,
        dial: { label: "Tries", unit: "", min: 1, max: 20, step: 1, value: 3 },
      },
      {
        id: "backpressure",
        name: "Backpressure limit",
        does: "Refuses new work while the queue is too long.",
        costs: "Refused requests are errors, but the accepted ones stay fast.",
        price: 1,
        dial: {
          label: "Queue limit",
          unit: "jobs",
          min: 5,
          max: 500,
          step: 5,
          value: 15,
        },
      },
      {
        id: "autoscale",
        name: "Auto-scale buffer",
        does: "Adds 6 worker slots in zone 2.",
        costs: "Adds $12 an hour and takes 15 s to warm up.",
        price: 12,
      },
      {
        id: "drain",
        name: "Connection drain",
        does: "Moves traffic and unfinished work off a dead zone in a second.",
        costs: "The zone that is left takes all of it at once, room or not.",
        price: 1,
      },
    ],
    nodes: [
      { id: "client", name: "Client", col: 0, row: 1 },
      { id: "lb", name: "Balancer", col: 1, row: 1 },
      { id: "az1", name: "Workers AZ-1", col: 2, row: 0 },
      { id: "az2", name: "Workers AZ-2", col: 2, row: 2 },
      { id: "queue", name: "Job queue", col: 3, row: 1 },
      { id: "db", name: "Database", col: 4, row: 1 },
    ],
    edges: [
      ["client", "lb"],
      ["lb", "az1"],
      ["lb", "az2"],
      ["az1", "queue"],
      ["az2", "queue"],
      ["queue", "db"],
    ],
    basePrice: 14,
    targets: { p99: 300, budget: 3600, cost: 28, ace: 2880 },
    build: (seed, rps) => new Blackout(seed, rps),
  },
};

export const SCENARIO_IDS = Object.keys(SCENARIOS) as ScenarioId[];
