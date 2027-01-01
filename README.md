# Faultline

**Break a distributed system, then keep it up.**

[Open Faultline](https://yaaf-some.github.io/fault-line/). It runs in your browser, on a
phone or a desktop, with nothing to install and no account.

<p>
  <img alt="The payment slowdown is over and the system is still down"
       src="https://raw.githubusercontent.com/yaaf-some/fault-line/shots/live/desktop-2-still-down.png"
       width="72%">
  <img alt="The same moment on a phone"
       src="https://raw.githubusercontent.com/yaaf-some/fault-line/shots/live/phone-2-still-down.png"
       width="24%">
</p>

The pictures are taken from the live site by each release that passes its live test. The
phone is Chromium emulating a Pixel 7.

## What you do

The first visit opens on an outage. A payment service slows down for twenty seconds, then
recovers, and your system stays down because of its own retries. Snap fixes into the slots
until it comes back.

Where a company has published a report on an outage of the same shape, the page retells it
beside the scenario and says what the model does not share with it. The plan for what comes
next is in [docs/design.md](docs/design.md).

| Scenario       | What breaks                                               | What you can reach for                                                            |
| -------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Retry storm    | A slow dependency turns retries into a metastable failure | Backoff with jitter, retry budget, circuit breaker, strict timeout, load shedding |
| Cache stampede | A viral spike lands as cached copies expire               | Request coalescing, stale-while-revalidate, connection cap, read replica          |
| Zone blackout  | Half the workers vanish and malformed jobs loop           | Dead-letter queue, backpressure, auto-scaling, connection drain                   |

Every fix has a running price and a downside, and the page says both. The 60-second
challenge grades you on latency, failed requests and cost. Switching everything on keeps
the system up and breaks the cost cap. The top grade asks for far fewer failures than the
goal does, and no single switch gets there. Copy a link to hand someone the exact run, or write it up as a decision record with
numbers measured against the same fault with no fixes.

## How it is built

![The simulation runs from a seed and a list of actions; the page draws it; a release
pipeline checks, publishes, tests and rolls back](docs/architecture.svg)

- A discrete-event simulation in TypeScript with no DOM in it. A seed and a list of actions
  always give the same run, so links replay and tests can assert on whole runs.
- The tests play every combination of fixes, at the starting dial settings, on three seeds,
  and fail the build if a scenario stops being winnable or losable.
- React draws the result. The state of a shared run lives in the address; there is no server.
- The build fails if the first visit grows past its weight budget.

Decisions and why: [headless engine](docs/adr/001-headless-deterministic-sim-engine.md),
[slots, not a canvas](docs/adr/002-curated-slots-over-freeform-canvas.md),
[state in the address](docs/adr/003-url-hash-state-zero-backend.md),
[release with no approval step](docs/adr/004-release-without-approval.md).

## How it ships

A pull request that passes every check is merged and released with nobody tapping anything.
The release tests the live site and puts the previous version back if that test fails.
[The whole path, and what it does not protect against](docs/releases.md).

## Run it

```sh
npm ci --ignore-scripts
npm run dev       # the simulator
npm run check     # lint, types, unit tests
```

## Limits

This is a model for building intuition, not a tool for sizing a real system. Networks take
no time, service times follow simple curves, and the prices are invented. Browser tests run
in Chromium only.

Each scenario says on screen what it assumes or has not measured:

- **Retry storm:** payments finish work that checkout has already given up on. A service that
  cancels that work could recover by itself.
- **Cache stampede:** how the database slows under load is a formula not measured from a
  real one.
- **Zone blackout:** not checked against real running software.

## Who built it

AI agents wrote the code, working from a plan and under the checks above. The repository
owner set the direction.
