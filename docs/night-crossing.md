# Night Crossing prototype

**Hold at Marker Six** is a single playable shift based on the [first-shift design
dossier](https://github.com/yaaf-some/fault-line/blob/docs/night-crossing-first-shift/docs/design-dossier/night-crossing/README.md).
Start with [issue #12 and its latest checkpoint](https://github.com/yaaf-some/fault-line/issues/12).

Run `npm ci` and then `npm run dev` from this branch. Open the project's
`/fault-line/?prototype=night-crossing` route. For the neutral control, append
`&mode=control`. Both have a 60-second simulation, the same two interventions, an
automatic pause at the first observed repeat, a shareable receipt, and an optional
next-watch beat. The original app entry point is `/fault-line/`.

## Simulator and fiction

The first Kestrel submission and its later resubmission are seeded arrival ordinals
483 and 3655 in the existing retry-storm scenario, seed 7. They are two independent
requests from the same fictional vessel. The application closes or clears according
to the caller's actual terminal result. A late upstream completion can remain visible
without reversing the original result. Ship movement is illustrative, triggered only
by successful clearance. Iona, Teo and the promise are authored. Updates do not alter
the relay or the priority of the vessel.

The two policies retain the scenario's default dials. The prototype allows one at a
time. The receipt uses raw outcomes and a fresh untreated run on the same seed. It
records simulated counts, failed and still outstanding work, and observed recovery,
without using legacy grade or cost targets. Share links include the engine and shift
format versions plus the policy log and update timestamps.

Run `npm run check`, `npm run build`, `node ci/check-size.mjs`, and
`npm run test:acceptance`. The acceptance suite includes both presentation arms,
keyboard operation, pause, a baseline comparison, link replay, Axe and a 320 px
viewport. Owner review on a physical iPhone and the non-engineer blind playtest are pending.
