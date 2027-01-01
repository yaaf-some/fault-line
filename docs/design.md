# Where Faultline is going

This is the plan for the next version. Only what the first section lists is built.

## Built now

Three scenarios, a sandbox, a 60-second challenge, share links, decision records, and real
outages retold beside the scenarios that have one.

## The goal

Practise the outage that carries on after its cause is gone, and show where every claim
comes from.

## Who it is for

| Who                                     | What they come for                                   |
| --------------------------------------- | ---------------------------------------------------- |
| An engineer before on-call or interview | To feel why a retry storm does not stop by itself    |
| Someone running a team learning session | A shared link that tells one story in fifteen minutes |
| A reviewer with one minute              | One outage, one fix, and proof it was not made up    |

## What is already out there

Read on 1 January 2027. Each does something well, and on the pages read, none describes
checking its results against running software.

| Example                                                                                  | Does well                                 |
| ---------------------------------------------------------------------------------------- | ----------------------------------------- |
| [Breakscale](https://github.com/workersio/breakscale)                                    | Build your own design from many parts     |
| [stability-sim](https://github.com/marcbrooker/stability-sim) | Drag-and-drop study of metastable failure |
| [Encore's essay on retries](https://encore.dev/blog/retries)                             | Explaining one idea with moving pictures  |

Faultline does not try to have the most parts. It goes deep on a few failures.

A study of 21 public outages of this kind found that retries kept more than half of them
going, and that shedding load was the most common way out
([Metastable Failures in the Wild](https://www.usenix.org/publications/loginonline/metastable-failures-wild)).

## Look and feel

A seismograph. The chart is the drum, the fault is the quake marked on it, and what keeps
shaking afterwards is the aftershock. A paper theme for daylight and a dark theme for the
night shift, both designed, so that no browser extension has to guess at one.

## Four ways through it

1. **First visit:** the outage is already happening. Try a fix, see why it worked.
2. **Real outage:** pick a published incident, play its shape, compare the two.
3. **On-call drill:** an alarm with the cause hidden. Read the signals, act, then be scored
   against the cause the simulator actually planted.
4. **Teach:** a link that walks a room through one story.

## Receipts

Every claim on screen carries one of three labels: checked against running software, taken
from a published report, or assumed. The first kind is written by a test run, never by hand.

## Order of work

1. Real outages beside the scenarios.
2. Checks of the simulator against real services, and the labels that come from them.
3. The seismograph look with its two themes.
4. The on-call drill.
5. Agents that try to break it (below).
6. An AI on-call engineer, scored against the planted cause. It stays only if it beats a
   plainer build.

## Agents that try to break it

- **Red team:** agents attack preview or local copies, never the live site.
- **Breaker:** agents inject bad releases, slow databases and traffic spikes, then check
  that recovery works. Load and spike tests run on a local copy, because a hosting plan's
  request limit can be shared with live sites.
- **Proof:** a finding counts only once it is a repeatable test that fails, then passes
  after the fix. Scripts decide pass or fail, not an agent's opinion.
- **Catch rate:** known bugs are planted on purpose, and the share the agents catch is
  published.
- **Showcase:** a page of what the agents broke and how it was fixed.

Anything that adds a running cost gets its cost written down before it is switched on.
