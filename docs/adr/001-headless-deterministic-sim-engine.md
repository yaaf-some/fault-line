# ADR 001: a headless, deterministic simulation engine

## Status

Accepted.

## Context

The product is a claim about how systems fail. If the failure is animated by hand, it
proves nothing and cannot be tested. Shared links and a comparison with "no fixes" also
need a run that can be repeated exactly.

## Decision

The simulation is a discrete-event engine in `src/engine`, with no DOM and no clock of its
own. It is driven in ticks of 100 ms of simulated time. All randomness comes from seeded
generators, with arrivals, service times and choices in separate streams. It does not use
`Math.log` or `Math.random`, whose results may differ between JavaScript engines.

A run is a scenario, a mode, a seed and a list of actions stamped with their tick.

## Consequences

- Tests play thousands of simulated seconds and assert on the outcome, including that the
  browser and Node reach the same numbers.
- Turning a fix on never changes who arrives or when, so comparisons are fair.
- A change to the engine can change what an old link replays. `ENGINE_VERSION` has to be
  bumped by hand with such a change, and links from another version are refused rather than
  replayed wrongly.
- The engine must stay cheap enough to run on the main thread of a phone.
