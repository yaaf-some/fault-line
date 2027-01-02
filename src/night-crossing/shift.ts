import { type RetryEvent, RetryStorm } from "../engine/retry-storm";
import { type Action, Run, TICKS_PER_SECOND, TIMED_SECONDS } from "../engine/run";
import { decode, encode } from "../utils/share";

export const SHIFT_SEED = 7;
export const SHIFT_TICKS = TIMED_SECONDS * TICKS_PER_SECOND;
export const SHIFT_CUE_TICK = 59;
export const POLICIES = ["budget", "shed", "open"] as const;
export type Policy = (typeof POLICIES)[number];

// Two submissions from the same ferry. Both are normal seeded arrivals. The second
// is a fresh application after the first one closes, rather than an engine retry.
const FIRST_CLEARANCE = 483;
const RESUBMISSION = 3655;
const SHIFT_FORMAT = "1";

export function clearanceOutcome(events: readonly RetryEvent[]) {
  const terminal = events.find(({ kind }) => kind === "answered" || kind === "failed");
  if (terminal) return terminal.kind === "answered" ? "Cleared" : "Unanswered";
  return events.length ? "Awaiting reply" : "Awaiting submission";
}

export class Shift {
  readonly run: Run;
  readonly first: readonly RetryEvent[];
  readonly second: readonly RetryEvent[];
  repeats = 0;
  refused = 0;
  recoverySecond: number | null = null;
  promisedAt: number | null = null;
  updatedAt: number | null = null;
  private healthySamples = 0;

  constructor(actions: Action[] = []) {
    this.run = new Run("retry-storm", "timed", SHIFT_SEED, actions);
    const relay = this.run.world;
    if (!(relay instanceof RetryStorm))
      throw new Error("The crossing requires a retry relay");
    this.first = relay.trackRequest(FIRST_CLEARANCE);
    this.second = relay.trackRequest(RESUBMISSION);
  }

  get policy(): Policy {
    const active = this.run.world.fixes;
    if (active.has("budget")) return "budget";
    if (active.has("shed")) return "shed";
    return "open";
  }

  get waiting() {
    return this.run.world.nodes().find(({ id }) => id === "payment")?.queue ?? 0;
  }

  get relayRestored() {
    return (
      this.run.seconds > (this.run.scenario.faultUntil ?? Infinity) &&
      !this.run.world.fault
    );
  }

  get backlog() {
    const sample = this.run.samples.at(-1);
    if (!sample) return false;
    const completed = sample.ok + sample.failed;
    return this.waiting > 20 || (completed > 0 && sample.ok / completed < 0.95);
  }

  setPolicy(policy: Policy) {
    if (this.run.tick < SHIFT_CUE_TICK || this.run.over || policy === this.policy) return;
    const previous = this.policy;
    if (previous !== "open") this.run.act({ type: "fix", id: previous, on: false });
    if (policy !== "open") this.run.act({ type: "fix", id: policy, on: true });
  }

  promise() {
    if (!this.relayRestored && !this.run.over && this.promisedAt === null) {
      this.promisedAt = this.run.tick;
    }
  }

  sendUpdate() {
    if (this.relayRestored && !this.run.over && this.updatedAt === null) {
      this.updatedAt = this.run.tick;
    }
  }

  step(ticks = 1) {
    for (let i = 0; i < ticks && !this.run.over; i++) {
      this.run.step();
      const calls = this.run.world.takeFlows().get("checkout>payment");
      this.repeats += calls?.retry ?? 0;
      this.refused += calls?.fail ?? 0;
      if (this.relayRestored && this.run.tick % TICKS_PER_SECOND === 0) {
        this.healthySamples = this.backlog ? 0 : this.healthySamples + 1;
        if (this.healthySamples === 3 && this.recoverySecond === null) {
          this.recoverySecond = this.run.seconds;
        }
      }
    }
  }

  totals() {
    const world = this.run.world;
    const answered = world.slices.reduce((sum, slice) => sum + slice.ok, 0);
    return {
      answered,
      failed: world.failedTotal,
      outstanding: world.offeredTotal - answered - world.failedTotal,
      repeats: this.repeats,
      refused: this.refused,
      recoverySecond: this.recoverySecond,
      ferry: clearanceOutcome(this.second),
    };
  }

  shareHash() {
    if (!this.run.over) return "";
    const { id, mode, seed, tick, actions } = this.run;
    const params = new URLSearchParams(encode({ id, mode, seed, tick, actions }));
    params.set("shift", SHIFT_FORMAT);
    if (this.promisedAt !== null) params.set("promise", String(this.promisedAt));
    if (this.updatedAt !== null) params.set("update", String(this.updatedAt));
    return params.toString();
  }

  static review(hash: string): Shift | null {
    const params = new URLSearchParams(hash.replace(/^#/, ""));
    const decoded = decode(hash);
    if (params.get("shift") !== SHIFT_FORMAT || !("run" in decoded)) return null;
    const { id, mode, seed, tick, actions } = decoded.run;
    if (
      id !== "retry-storm" ||
      mode !== "timed" ||
      seed !== SHIFT_SEED ||
      tick !== SHIFT_TICKS
    ) {
      return null;
    }
    const active = new Set<string>();
    for (const action of actions) {
      if (
        action.type !== "fix" ||
        (action.id !== "budget" && action.id !== "shed") ||
        action.tick < SHIFT_CUE_TICK ||
        action.tick >= SHIFT_TICKS ||
        action.on === active.has(action.id)
      ) {
        return null;
      }
      if (action.on) active.add(action.id);
      else active.delete(action.id);
      if (active.size > 1) return null;
    }
    const shift = new Shift(actions);
    const promise = params.get("promise");
    const update = params.get("update");
    const restorationTick =
      (shift.run.scenario.faultUntil ?? Infinity) * TICKS_PER_SECOND + 1;
    if (
      promise !== null &&
      (!/^\d{1,3}$/.test(promise) || Number(promise) >= restorationTick)
    ) {
      return null;
    }
    if (
      update !== null &&
      (!/^\d{1,3}$/.test(update) ||
        Number(update) < restorationTick ||
        Number(update) >= SHIFT_TICKS)
    ) {
      return null;
    }
    shift.promisedAt = promise === null ? null : Number(promise);
    shift.updatedAt = update === null ? null : Number(update);
    shift.step(SHIFT_TICKS);
    return shift;
  }
}
