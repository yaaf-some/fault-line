// Client > API gateway > checkout service > payment upstream.
//
// The payment service has 20 workers at 80 ms each, so it can do 250 calls a second. At 100
// requests a second that is plenty. When it slows to 900 ms, checkout times out and tries
// again, up to four tries each. Work that checkout has given up on stays in the payment
// service's line and still gets done. Once the line is longer than the timeout can cover,
// every try times out, so four tries per request keep arriving (400 a second against a
// capacity of 250) and the line never drains, even after the payment service is fast again.

import { Breaker, Pool, RetryBudget } from "./primitives";
import { exponential } from "./random";
import { MS, SECOND } from "./scheduler";
import { type NodeView, World } from "./world";

const CHECKOUT_WORKERS = 250;
const PAYMENT_WORKERS = 20;
const PAYMENT_LINE = 1500;
export const BASE_TIMEOUT = 600;

export class RetryStorm extends World {
  private readonly checkout = new Pool(CHECKOUT_WORKERS, 250);
  private readonly payment = new Pool(PAYMENT_WORKERS, PAYMENT_LINE);
  private readonly budget = new RetryBudget(0.1);
  private readonly breaker = new Breaker(0.5);
  private inFlight = 0;

  apply(): void {
    this.breaker.threshold = this.dial("breaker") / 100;
    this.budget.ratio = this.dial("budget") / 100;
  }

  setFault(on: boolean): void {
    this.fault = on;
  }

  private timeout(): number {
    return (this.fixes.has("timeout") ? this.dial("timeout") : BASE_TIMEOUT) * MS;
  }

  protected request(done: (ok: boolean) => void): void {
    this.flow("client>gateway", "ok");
    this.budget.request();
    this.clock.after(4 * MS, () => {
      const entered = this.checkout.enter(() => {
        const leave = (ok: boolean) => {
          this.checkout.leave();
          done(ok);
        };
        this.clock.after(8 * MS, () => this.attempt(1, leave));
      });
      this.flow("gateway>checkout", entered ? "ok" : "fail");
      if (!entered) done(false);
    });
  }

  private attempt(n: number, leave: (ok: boolean) => void): void {
    if (this.fixes.has("shed") && this.inFlight >= this.dial("shed")) {
      this.flow("checkout>payment", "fail");
      leave(false);
      return;
    }
    const breaking = this.fixes.has("breaker");
    if (breaking && !this.breaker.allow(this.clock.now)) {
      this.flow("checkout>payment", "fail");
      leave(false);
      return;
    }
    this.inFlight += 1;
    this.slice().attempts += 1;
    this.flow("checkout>payment", n === 1 ? "ok" : "retry");

    let settled = false;
    const settle = (ok: boolean) => {
      if (settled) return;
      settled = true;
      this.inFlight -= 1;
      if (breaking) this.breaker.record(this.clock.now, ok);
      if (ok) leave(true);
      else this.retry(n, leave);
    };
    this.clock.after(this.timeout(), () => settle(false));
    const accepted = this.payment.enter(() => {
      const base = this.fault ? 880 * MS : 40 * MS;
      const spread = this.fault ? 20 * MS : 40 * MS;
      this.clock.after(base + exponential(this.service, spread), () => {
        this.payment.leave();
        settle(true);
      });
    });
    if (!accepted) this.clock.after(2 * MS, () => settle(false));
  }

  private retry(n: number, leave: (ok: boolean) => void): void {
    const budgeted = this.fixes.has("budget");
    const tries = budgeted ? 3 : 4;
    if (n >= tries || (budgeted && !this.budget.take())) {
      leave(false);
      return;
    }
    let wait = 0;
    if (this.fixes.has("backoff")) {
      // Exponential backoff with full jitter: a random wait up to base * 2^(n-1).
      const ceiling = Math.min(2 * SECOND, this.dial("backoff") * MS * (1 << (n - 1)));
      wait = this.choice() * ceiling;
    }
    this.clock.after(wait, () => this.attempt(n + 1, leave));
  }

  nodes(): NodeView[] {
    const line = this.payment.waiting;
    const pool = this.checkout.busy / CHECKOUT_WORKERS;
    const open = this.fixes.has("breaker") && this.breaker.state !== "closed";
    return [
      { id: "client", health: "ok", load: 0, queue: 0, note: `${this.load} req/s` },
      { id: "gateway", health: "ok", load: 0, queue: 0, note: "routes" },
      {
        id: "checkout",
        health: pool > 0.95 ? "bad" : pool > 0.7 || open ? "warn" : "ok",
        load: pool,
        queue: this.checkout.waiting,
        note: open
          ? this.breaker.state === "open"
            ? "breaker open"
            : "probing"
          : `${this.checkout.busy} busy`,
      },
      {
        id: "payment",
        health: line > 100 ? "bad" : this.fault || line > 20 ? "warn" : "ok",
        load: this.payment.busy / PAYMENT_WORKERS,
        queue: line,
        note: this.fault ? "900 ms" : "80 ms",
      },
    ];
  }
}
