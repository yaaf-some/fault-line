# First-shift engine evidence

Measured on 2027-01-02 against main at `b50f11c` and the open [scoring draft](https://github.com/yaaf-some/fault-line/pull/11) at `4f55404`. The two revisions agree on every number in this sweep. The sweep measures the existing model and these scenario settings. Its results are evidence about the clearance relay, not about real traffic or player behavior.

## Reproduce the sweep

Run the [probe](sweep.mjs) from the repo root with Node 24. It uses the checked-in simulator and has no added dependencies.

```sh
node --experimental-transform-types docs/design-dossier/night-crossing/sweep.mjs
```

To compare an engine revision in another checkout, add its root as the final argument. The probe runs the 60-second timed retry-storm scenario on seeds 1, 2, 3, 7, 11, 19, 31, 42. The scenario is configured for 100 requests per second, with a slowdown from simulated second 5 through 25. For each seed it runs an untreated baseline and then enables one policy at simulated second 8, 15 or 25, leaving it on. It reruns each treated action log to check that the measured results are deterministic and checks that offered totals match its untreated run. The arrival RNG is separate from the policy and service RNGs in the engine.

## What happened

Values are medians across the eight seeds, except the recovery count. Fractional medians summarize whole-request counts across runs.

| Policy                | Applied at second | Total failed | Repeats sent toward relay | Immediate cap refusals | Waiting at second 25 | Recovered by 60 s | Recovery second |
| --------------------- | ----------------: | -----------: | ------------------------: | ---------------------: | -------------------: | ----------------: | --------------: |
| Untreated             |                 — |         5381 |                     16354 |                      0 |                 1500 |               0/8 |               — |
| Limit repeats to 10%  |                 8 |       3099.5 |                       828 |                      0 |                 1500 |               8/8 |              41 |
| Refuse overflow at 30 |                 8 |       2635.5 |                      1393 |                   2230 |                 1190 |               8/8 |              36 |
| Refuse overflow at 12 |                 8 |       2533.5 |                       829 |                 2311.5 |                  690 |               8/8 |            36.5 |
| Limit repeats to 10%  |                15 |       3100.5 |                    3207.5 |                      0 |                 1500 |               8/8 |              41 |
| Refuse overflow at 30 |                15 |       2795.5 |                      6332 |                    701 |                 1500 |               8/8 |            37.5 |
| Refuse overflow at 12 |                15 |       2851.5 |                      3293 |                 1768.5 |                 1469 |               8/8 |            40.5 |
| Limit repeats to 10%  |                25 |       3099.5 |                      6070 |                      0 |                 1500 |               8/8 |              41 |
| Refuse overflow at 30 |                25 |       2795.5 |                      6332 |                    701 |                 1500 |               8/8 |            37.5 |
| Refuse overflow at 12 |                25 |         2872 |                    6048.5 |                  846.5 |                 1500 |               7/8 |              41 |

A repeat counts when checkout dispatches it, even if the upstream queue cannot accept it. A cap refusal is an immediate rejection before that dispatch. These arms have the breaker off, so the edge's failure count isolates these cap refusals. The column excludes other failure paths. Total failures count terminal caller outcomes by the shift boundary. Requests still outstanding are separate. The queue at second 25 is read at the boundary immediately before the scheduled recovery action is applied.

For this sweep, recovery means three consecutive one-second checkpoints after the fault with at most 20 requests waiting at the relay and at least 95% of finished requests succeeding in the engine's trailing two-second outcome window. The table gives the median checkpoint at which that condition was confirmed, among seeds that met it. The threshold is a prototype definition to verify with the team.

## What this means for the first shift

- **Show the backlog after the green light.** Untreated runs stayed congested through the shift. Even with early interventions, the median queue still held hundreds or more when the slowdown ended. Relay speed and clearance success need separate cues.
- **Give the two policies different consequences.** The default overflow cap beat the default repeat budget on median terminal failures and recovery time at all three timings. It explicitly refused calls. The repeat budget sent fewer repeats at the tested timings and avoided those cap refusals, but callers could still fail via timeouts or other paths. Show those distinctions in the instrument and receipt. Avoid a generic score that makes the cap the obvious answer.
- **Test timing before changing the dial.** A tighter cap helped reduce waiting when applied early but took longer to confirm recovery when applied at second 15. At second 25 it recovered only seven of eight seeds. Keep the default cap for the first comparison and test whether players value the difference between refusing early and continuing to accept first attempts. If both choices feel equivalent or one is an obvious answer, revise the scenario before expanding.
- **Track a named ship with real trace events.** Neither checked engine exposes per-request history. The public design sketches are standalone HTML experiments, and the dossier describes a separate Incident Command board. I could verify the sketches and both engine revisions, but the Incident Command board was absent from this checkout and the public branch list. Use [the observer and replay requirements](README.md#simulator-contract) before making per-ship claims.
