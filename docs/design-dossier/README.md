# Faultline — Behind the Window

_Game design research, an original creative dossier and prototype handoff for Codex._

> Owner's objective: turn a deterministic web incident simulator into a memorable original game for people with no systems-engineering background. Challenge the premise rather than merely adding story to a dashboard.

**Reading order:** Part I covers evidence, the initial directions and the testable prototype. Part II explores more exciting worlds that reuse the engine. Part III records the owner's new Night Crossing story direction. None of the pitches is approved final canon.

# Part I — Research and design

## 1. The premise: the simulator is a strength, but it isn't yet a player loop

Faultline already has an unusually useful building block: a deterministic, replayable incident simulator. The experimental Incident Command board follows a checkout that times out, displays repeat requests congesting the payment queue, offers retry budget and load shedding, and compares the resulting incident with its identical untreated baseline. The original simulator also has cache stampede and zone blackout scenarios.

Public context: [Issue #12 — project handoff](https://github.com/yaaf-some/fault-line/issues/12), [repository](https://github.com/yaaf-some/fault-line), [inspected public revision b50f11c](https://github.com/yaaf-some/fault-line/tree/b50f11caa67ef74c2b7be2f110817cfc815367860ef884334d7feefcc48efae1). The public build and experimental board may differ. The original research included interaction with the public Faultline build, not the private experimental board. The commercial games were not personally played for the study; the comparison draws on developer documentation, official trailers/gameplay descriptions, store descriptions and interviews. Opening timing is approximate and describes representative activities, not a stopwatch-verified transcript. Treat predicted player response as a hypothesis.

### A promising simulation with a weak player loop

Faultline itself is the closest example: there is a satisfying causal demonstration once a harmful feedback loop is understood, but the intervention and counterfactual can exhaust the motivation. Knowing that a retry limit improves the graph is not necessarily a reason to start a new shift. No claim about public adoption or player retention is warranted without testing.

The real opportunity is to turn repeatable causality into a recurring decision where legitimate goals are in conflict. Do not assume players want to operate computer infrastructure or monitor abstract traffic.

![Original design diagram: loop](diagrams/loop.svg)

**Design thesis:** Observe something in a specific world → identify what matters → choose between real costs → see the system respond → meet the consequences later. The next shift should be desirable because its commitments and context have changed, not merely because the next failure is larger.

## 2. Six desk / workstation comparisons

### Papers, Please — Lucas Pope

![Papers Please Lucas Pope gameplay checkpoint screenshot](https://skillbox.ru/upload/setka_images/10135513102022_3ea678bf2b84d85a7199b05cae5ce65f6d08e648.jpg)

_Visual reference: [Что такое геймдизайн / Skillbox Media](https://skillbox.ru/media/gamedev/chto-takoe-geymdizayn/) — Papers Please Lucas Pope gameplay checkpoint screenshot. Reference only; not a game asset._

**Observation from primary sources:** the player works a border checkpoint, comparing presented documents against rules that become more demanding. Acceptance or rejection is an immediate physical action; inspection errors prompt citations, while end-of-day finances connect performance to household obligations. The booth compresses an entire society into a handful of interactions. Pope's mobile-port diary explains how the original layout and object manipulation were adapted rather than simply scaled.

**Opening / feedback:** establish the job and a small rule set, inspect a visitor, make a decision, see them leave. Repeated encounter, immediate correction when wrong, later household and story outcomes.

**Design hypothesis:** obligation makes efficient repetitive work matter. Introduce a person before a rule violation, not a textbook on failure modes. Do not recreate this game's passport mechanics, border setting, characters, dialogue or look.

- [Official trailer, Lucas Pope](https://www.youtube.com/watch?v=_QP5X6fcukM)
- [Developer's Papers, Please development logs](https://dukope.com/devlogs/papers-please/)
- [Mobile postmortem, Lucas Pope](https://dukope.com/devlogs/papers-please/mobile/)

### Dispatch — AdHoc Studio

![Dispatch AdHoc Studio dispatch screen gameplay screenshots](https://xboxwire.thesourcemediaassets.com/sites/2/2026/03/Shift_Gameplay_3_XboxWire-f870b1c4bdcbb7627b39-1900x1080.jpg)

_Visual reference: [Dispatch Coming to Xbox Play Anywhere: Find Out More About This Unique, Beloved Adventure - Xbox Wire](https://news.xbox.com/en-us/2026/03/26/dispatch-xbox-partner-preview/) — Dispatch AdHoc Studio dispatch screen gameplay screenshots. Reference only; not a game asset._

**Observation from primary sources:** a superhero office comedy with character interactions and desk-based dispatch work. Assigning a person to an emergency weighs their suitability against other demands; outcomes and office relationships create a larger story beyond any single call. The studio's production notes describe a substantial writing and animation burden.

**Opening / feedback:** the opening establishes protagonist and job stakes before the repetitive dispatch role takes over; the desk is not necessarily reached in five literal minutes. Once at the station, call assignment yields a concrete selection and resolved outcome. Other calls and relationships make assignment costly.

**Design hypothesis:** the player anticipates the next interaction with a recurring person, not merely the next task. Faultline can use a tiny original cast and short scripted exchanges, rather than an expensive cinematic production.

- [Official launch trailer](https://www.youtube.com/watch?v=fTVgX7b1N8E)
- [Official Steam description and gameplay media](https://store.steampowered.com/app/2592160/Dispatch/)
- [AdHoc Studio production context](https://adhocstudio.com/about)
- [Programmer Kiera Williams interviewed by DigiPen](https://www.digipen.edu/showcase/news/dispatch-game-programmer-digipen-adhoc)
- [Studio anniversary account of player engagement](https://adhocstudio.com/news/dispatch-one-year-anniversary/) (developer-reported reception, not proof of mechanism)

### Not For Broadcast — NotGames

![Not For Broadcast editing desk official gameplay screenshot](https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1147550/ss_5375cf2cdde46ca9eabde8645fffbeeba7f0ec03.1920x1080.jpg?t=1733137855)

_Visual reference: [Not For Broadcast on Steam](https://store.steampowered.com/app/1147550/Not_For_Broadcast/) — Not For Broadcast editing desk official gameplay screenshot. Reference only; not a game asset._

**Observation from primary sources:** the player sits at a commercial television editing booth, chooses live camera sources, deals with disruptive content and alters what people see. The work itself shifts the political context. The official launch trailer describes almost 43 hours of filmed material, a major warning for a small team.

**Opening / feedback:** learn the controls through an active broadcast; changing camera or censoring content changes what the viewer receives immediately. Keeping a broadcast coherent while choosing what to reveal produces conflicting imperatives.

**Design hypothesis:** an instrument whose effect is visible seconds later makes a static desk feel alive. Show consequences in a world view instead of a KPI panel; retain a much smaller content footprint.

- [Official controlling-the-broadcast trailer](https://www.youtube.com/watch?v=5vxZNj0C7fQ)
- [Official launch trailer](https://www.youtube.com/watch?v=j9yrE6ymHwQ)
- [Official Steam page](https://store.steampowered.com/app/1147550/NotForBroadcast/)
- [Publisher press material: development and final DLC](https://www.gamespress.com/en-US/Behind-the-Scenes-Not-For-Broadcast-Team-Talks-Game-Development-and-Fi)

### Beholder — Warm Lamp Games

![Beholder game official apartment cross section gameplay screenshot](https://minireview.io/common/uploads/review/e7dff51f626adf01da6be0906205c45c.jpg)

_Visual reference: [Beholder Review & User Ratings](https://minireview.io/adventure/beholder) — Beholder game official apartment cross section gameplay screenshot. Reference only; not a game asset._

**Observation from official developer/publisher descriptions:** as building manager, the player is responsible both for tenants and for surveillance under an authoritarian system. Inspecting rooms and collecting information can fulfill one obligation while violating another. It is an adjacent management game rather than a literal fixed desk.

**Opening / feedback:** tutorial-like establishment of the building and the manager's duties; immediate access to resident information, followed by the consequences of reporting or withholding it.

**Design hypothesis:** the people a player encounters repeatedly should have their own incompatible reasons for asking the player to act. Policy should produce difficult decisions without treating people as resources only.

- [Publisher's official overview and trailer](https://curvegames.com/our-games/beholder/)
- [Developer's Steam page](https://store.steampowered.com/app/475550/Beholder/)

### No, I'm Not a Human — Trioskaz

![No I'm Not a Human Trioskaz door visitor gameplay screenshot](https://www.oyungunlugu.com/uploads/images/news/no-im-not-a-human-og-1920-1080.jpg)

_Visual reference: [Kapıyı çalan kim? No, I'm not a Human çıktı!](https://www.oyungunlugu.com/oyun-haberleri/kapiyi-calan-kim-no-im-not-a-human-cikti) — No I'm Not a Human Trioskaz door visitor gameplay screenshot. Reference only; not a game asset._

**Observation from developer and publisher material:** an enclosed domestic space with arrivals, scarce safety, uncertain identity and visitors with potentially conflicting motives. The developers' FAQ describes variation in visitor roles and arrival days. Admitting someone is a visible action whose ultimate consequence may remain uncertain.

**Opening / feedback:** confront an arrival, look and listen, choose whether to allow access, then live with the person and their new information. The uncertainty is not purely a mechanical error signal.

**Design hypothesis:** the next arrival can fascinate or worry a player even when the interaction remains static. Night Crossing can use uncertainty about motives, but must not equate displaced people or infrastructure anomalies with inherently dangerous identities. Do not copy the game's setting, guest test, cast, writing or visual style.

- [Developer FAQ](https://www.patreon.com/Trioskaz/posts/answering-asked-116628794)
- [Developer's official video channel](https://www.youtube.com/channel/UCixHpf9-59ykqK17iz20nbA)
- [Official Steam page](https://store.steampowered.com/app/3180070/No_Im_not_a_Human/)
- [Development/publishing discussion](https://www.youtube.com/watch?v=TprnXGVnLTE)

### Return of the Obra Dinn — Lucas Pope

![Return of the Obra Dinn Lucas Pope book gameplay screenshot](https://www.nintendo.com/eu/media/images/06_screenshots/games_5/nintendo_switch_download_software_2/nswitchds_returnoftheobradinn/NSwitchDS_ReturnOfTheObraDinn_01.jpg)

_Visual reference: [Return of the Obra Dinn | Nintendo Switch download software | Games | Nintendo UK](https://www.nintendo.com/en-gb/Games/Nintendo-Switch-download-software/Return-of-the-Obra-Dinn-1633060.html) — Return of the Obra Dinn Lucas Pope book gameplay screenshot. Reference only; not a game asset._

**Observation from developer diaries:** the player investigates a vanished ship crew, reconstructing events from frozen moments and organizing evidence in a book. It is not a pure desk game, but its book and investigation offer a useful indirect comparison. Pope explicitly discusses the book as a way to organize a large amount of evidence in his 2019 devlog.

**Opening / feedback:** an invitation to investigate and an early discovery establish the mystery; observation exposes evidence, which the player records before receiving eventual confirmation. Understanding an earlier clue changes subsequent interpretation.

**Design hypothesis:** Faultline's unique asset, deterministic replay, could be an instrument of inquiry and accountability. Show evidence rather than simply explain what went wrong. Avoid copying ship mystery, magical watch, black-and-white interface, or its match-three confirmation structure.

- [Developer's complete Obra Dinn devlogs](https://dukope.com/devlogs/obra-dinn/)
- [Initial project diary](https://dukope.com/devlogs/obra-dinn/tig-00/)
- [2019 development notes on the book and evidence](https://dukope.com/devlogs/obra-dinn/tig-37/)
- [Developer's modeling retrospective](https://dukope.com/devlogs/obra-dinn/video-11/)

## 3. What actually drives another shift?

| Comparison          | Early activity (representative, not exact timing) | Feedback in seconds                                | Source of difficult choices                       | Reason to continue                              |
| ------------------- | ------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------- |
| Papers, Please      | Process the first entrants and rules              | Approval/rejection, visible next entrant, citation | Duty, pay, mercy, family                          | New rules and recurring people reshape tomorrow |
| Dispatch            | Story setup, learn the work and colleagues        | Selection; call outcome in dispatch mode           | Person/skill mismatch, availability, loyalty      | Characters and unresolved relationships         |
| Not For Broadcast   | Learn the editing desk during a show              | Monitor and output visibly change                  | Coherent show vs editorial choices; time pressure | Changes in broadcasts and society               |
| Beholder            | Learn duties in an inhabited building             | Search, information, tenant reactions              | State obligations vs tenants and family           | Relationships and accumulating consequences     |
| No, I'm Not a Human | Face arrivals and decide on access                | Changed household and conversation                 | Uncertainty, safety, hospitality                  | Learn who returned and what changed             |
| Obra Dinn           | Discover the first mystery evidence               | A scene or clue now accessible                     | Evidence ambiguity, inference, patience           | Resolve a compelling mystery                    |
| Faultline today     | Follow a request, see overload and act            | Immediate simulation feedback                      | Mainly a technical choice                         | A baseline comparison; next scenario if curious |

**Cross-game lessons (hypotheses, not measured causal findings)**

- A player needs a legible verb almost immediately: admit, allocate, select, inspect or refuse. Faultline's first verb should not be learning the architecture.
- Immediate feedback should make the verb satisfying, while delayed feedback makes its meaning difficult.
- A memorable recurring decision has two intelligible sides, not a correct technical option hiding behind terminology.
- Persistent relationships and commitments are less costly than a huge branching campaign when they are represented through short scenes and state.
- Reuse deterministic rules, not static scripts masquerading as physics. Use scripts for personal context that the simulator cannot derive.
- Never confuse satisfying traffic choreography with a game. The player must want to intervene and care about afterward.

The sources establish observable mechanics and development trade-offs. They do not establish why particular players love the games; sales, testimonials and positive reviews are not causal evidence. The playtest below is designed to test the specific hypotheses for Faultline.

## 4. Three original directions for Faultline

These are working concepts, not adaptations of any of the games above. Each would have a different creative identity and reason to exist.

### I. Common Hours — recommended in the initial study

_Everyone is waiting for something._

![industrial coastal town small shops at twilight](https://cdn.mytravelnotes.co.kr/images/codex/tongyeong-july-night-harbor-20260703-04.webp)

_Visual reference: [Best of Tongyeong in July: Dongpirang & Gangguan Night View | 여행다이어리](https://www.mytravelnotes.co.kr/en/tongyeong-july-dongpirang-gangguan-night-course) — industrial coastal town small shops at twilight. Reference only; not a game asset._

You operate the shared digital infrastructure of a declining industrial town whose independent businesses increasingly depend on one network. Through your terminal, you encounter ordinary people going about their lives. When the system begins to fail, you decide how it fails and whom you disappoint.

**Recurring decision:** Keep accepting everybody's requests, or restrict service to prevent a wider collapse.

**Two defensible outcomes:**

- Preserve access for as long as possible, accepting the risk of a prolonged outage.
- Refuse some requests early, improving the prospect of recovery but turning people away.

**Campaign:** Six to eight shifts following the town through a week of increasing commercial activity and infrastructure strain.

**Small-team burden:** Medium. Approximately 25–40 person-days for an initial short campaign, including implementation, original art, writing and testing.

### II. Faultline: Witness

_Every failure leaves a trail._

![investigation desk case files analog terminal](https://redoxxstudio.com/images/feature_truth.png)

_Visual reference: [ECHOES: Interactive Crime Thriller — Redoxx Studio](https://redoxxstudio.com/) — investigation desk case files analog terminal. Reference only; not a game asset._

You investigate unexplained service failures for an independent reliability commission. Different organisations provide incomplete, sometimes contradictory accounts. Your instrument lets you reconstruct what happened and run alternative histories.

**Recurring decision:** Commit to a conclusion based on current evidence, or spend limited investigative resources testing an alternative explanation.

**Two defensible outcomes:**

- Issue a timely finding that permits recovery work to proceed, acknowledging uncertainty.
- Delay your finding to obtain stronger evidence, potentially preventing an incorrect intervention.

**Campaign:** Five interconnected investigations, ending with a failure that contradicts earlier assumptions.

**Small-team burden:** Medium–high. Approximately 35–55 person-days. Every investigation needs coherent clues and carefully tested alternative explanations.

### III. The Maintenance Window

_Tomorrow is built tonight._

![retro industrial maintenance control room](https://hips.hearstapps.com/hmg-prod/images/gettyimages-524857464-master-1526303847.jpg)

_Visual reference: [12 Really Cool Retro Control Rooms](https://www.popularmechanics.com/technology/design/g20681640/control-rooms/) — retro industrial maintenance control room. Reference only; not a game asset._

You prepare a network before it opens each morning. Your maintenance budget is limited; every upgrade represents something else left vulnerable. Once the network opens, you observe how your preparations withstand the day's unexpected demands.

**Recurring decision:** Spend your scarce resources on preventing a particular failure or conserve them for future maintenance.

**Two defensible outcomes:**

- Invest in resilience, reducing particular risks while exhausting reserves.
- Preserve reserves, accepting greater exposure to failures during the coming shift.

**Campaign:** Seven successive operating days with persistent maintenance decisions and increasingly demanding conditions.

**Small-team burden:** Medium. Approximately 20–35 person-days. Less narrative content, but substantial balance testing and a new persistent economy.

These images are atmospheric references, not final Faultline artwork. The production estimates are provisional planning estimates, not measured development times.

### Which direction makes the best use of what we already have?

Subjective pre-playtest design assessment (scores out of five):

| Direction          | Existing engine fit | Emotional potential | Distinctive premise | Small-team feasibility |
| ------------------ | ------------------: | ------------------: | ------------------: | ---------------------: |
| Common Hours       |                   5 |                   5 |                   4 |                      4 |
| Witness            |                   3 |                   4 |                   5 |                      3 |
| Maintenance Window |                   5 |                   3 |                   3 |                      4 |

![Original design diagram: directions](diagrams/directions.svg)

The initial recommendation was **Common Hours**. Witness would be the alternative if playtesting reveals people enjoy understanding failures much more than responding to them. It makes particularly strong use of deterministic counterfactuals.

**Note:** The subsequent visual-world discussion and owner story extension shift the leading creative candidate to Night Crossing; see Part II. Common Hours remains a fully preserved reference study and testable fallback, not a requirement to build it first.

## 5. Common Hours — the creative direction

### The world

Brindle is a fictional town transitioning from old industrial infrastructure to a cooperative digital network.

A florist, a repair workshop, a bakery and the weekend covered market all rely on the same payments and ordering system. They are independent businesses, but their digital infrastructure connects them in ways they rarely think about.

You're the evening network steward. You never physically visit the town. You get to know it through its requests, small conversations, acknowledgements, complaints and the work people are trying to complete.

Three recurring characters would be sufficient initially:

- **Mara Bell:** A market organiser who values predictability over impressive performance.
- **Niko Hale:** A workshop owner who depends on successful payments and dislikes being told to wait.
- **Senn Voss:** The other network steward, whose approach to reliability differs from yours.

None needs an elaborate branching biography. The player learns who they are gradually, through working alongside them.

### The visual identity

Abandon the appearance of a conventional monitoring dashboard. Instead, imagine a purpose-built **signal desk**: a warm, slightly weathered electronic instrument with a central transmission path, recessed controls, illuminated channels and small strips of incoming correspondence.

![vintage railway signal box interior](https://www.steve-banks.org/images/historical/banbury_station_and_loco_shed/banbury_signal_boxes/sig_ban_s_int2_600_400_72.jpg)

_Visual reference: [Banbury signal boxes - Steve Banks](https://www.steve-banks.org/prototype-and-traffic/238-banbury-signal-boxes) — vintage railway signal box interior. Reference only; not a game asset._

![railway dispatch control panel track diagram](https://images.squarespace-cdn.com/content/v1/62c5c63fb6671e2226ec8746/1657131378048-1CN9CJDQCLGZNJ3I1LUN/Dispatch%2BDesk%2B1%2BRev.jpg?format=2500w)

_Visual reference: [Dispatch Control Systems — Innovative Operations Technology](https://www.iopertech.com/control-systems) — railway dispatch control panel track diagram. Reference only; not a game asset._

![small industrial harbor town market dusk](https://cdn.mytravelnotes.co.kr/images/codex/tongyeong-july-night-harbor-20260703-04.webp)

_Visual reference: [Best of Tongyeong in July: Dongpirang & Gangguan Night View | 여행다이어리](https://www.mytravelnotes.co.kr/en/tongyeong-july-dongpirang-gangguan-night-course) — small industrial harbor town market dusk. Reference only; not a game asset._

The essential qualities:

- A deep graphite and muted teal palette, with amber representing accumulating pressure.
- Moving packets that have readable shapes and direction.
- Mechanical interventions that visibly change the transmission path.
- Subtle original interface sounds: incoming signals, relays engaging, and the changing rhythm of healthy traffic.
- Human messages that appear only when meaningful events occur.

The architecture remains recognisable as architecture. We do not replace it with an unrelated metaphor.

### The signature mechanic

**Follow one request, then decide the fate of thousands like it.**

You select an individual payment journey. You watch it wait, fail to receive an answer, and trigger another attempt. That attempt does not erase the first. Another copy appears. Then another.

Soon, transactions that arrived perfectly normally are unable to finish because the system is still attempting to complete earlier requests.

The player discovers something with their own eyes:

> Trying harder is making everything worse.

That is Faultline's equivalent of the signature moment in a great deduction game. Importantly, the existing simulator can produce it rather than needing us to write a predetermined sequence.

## 6. Storyboard — the first five minutes

The first shift is called **Market Closing**. The proposed timings are wall-clock design targets. Simulation time is separately controlled so the original 60-second incident can unfold at a comfortable pace.

### 00:00–00:30 — Someone is waiting

![Original design diagram: opening](diagrams/opening.svg)

The player arrives at an already-operating workstation. No introductory essay. No scenario selection. No lecture about distributed systems.

A message arrives from Mara:

> “We're closing in a minute. Still a few payments coming through.”

The player taps a moving transaction to follow its journey.

**Simulated:** Normal request arrivals, work entering checkout, payment processing and completion.

**Scripted:** Opening conversation and setting.

### 00:30–01:10 — Something starts going wrong

![Original design diagram: storm](diagrams/storm.svg)

The payment instrument slows. The selected transaction fails to receive a timely answer. New attempts begin appearing on the same transmission line. Its quiet rhythm becomes increasingly frantic.

**The player sees the cause before being told its name.**

Senn's message arrives:

> “The payment service is slow. Look at what checkout's doing.”

No suggestion of which fix is correct.

**Simulated:** Timeouts, repeat attempts, queue growth and unfinished payment work.

**Player action:** Tap the checkout or payment stage, follow a request and inspect its history.

### 01:10–02:00 — The first decision

Checkout is running out of room.

| Limit repeat attempts                                                | Refuse excess work                                          |
| -------------------------------------------------------------------- | ----------------------------------------------------------- |
| Let new payments continue arriving, but stop most repeated attempts. | Limit the number of payments checkout is trying to process. |
| Some transactions that might have succeeded later will fail.         | Some customers will be refused immediately.                 |

A player selects and applies either instrument directly at the relevant node. These are the existing retry budget and load shedding mechanics, presented in ordinary language. Technical terms can appear in smaller detail labels for interested players.

The player engages an instrument and watches its first consequences within seconds. A retry limit reduces accepted repeat attempts; load shedding begins refusing additional calls under pressure.

Neither makes the accumulated queue disappear. That delay makes intervention feel like operating a real system rather than pressing a magic recovery button.

First use deterministic runs to tune both choices so each has a meaningful advantage. If one consistently dominates the other, we have designed a multiple-choice question, not a difficult decision.

### 02:00–03:00 — The failure ends, but it's still happening

The payment service returns to normal speed. A recovery indicator illuminates. Yet payments are still failing.

This is the dramatic centre of the shift, because the simulator produces a contradiction the player can see.

The player can:

- Observe the backlog drain.
- Inspect their original transaction.
- Maintain or change their intervention.
- Decide when it is worth removing an imposed restriction.

Mara sends another message, selected according to the actual simulated outcome:

> “Some of the shops are working again. Others are still waiting. What should I tell them?”

Do not invent a successful payment for any specific character unless the engine actually recorded it.

### 03:00–04:00 — Accountability

The shift ends. Instead of a conventional victory screen, the player receives a concise **shift receipt**.

![Original design diagram: receipt](diagrams/receipt.svg)

**Market Closing — illustrative receipt, actual figures would come from the simulation.**

- Your intervention: Repeat attempts limited.
- System outcome: Recovery observed.
- What changed: Fewer repeat attempts entered the overloaded service. Some callers lost the opportunity to try again. Accumulated work still had to finish.
- Message from Mara: “Next time, tell me before people start calling the office.”

The player is offered a counterfactual replay of the exact same incident. Not just chart lines — a visual comparison of what actually happened against what the network would have done if left alone. Faultline can offer something many authored narrative games cannot.

### 04:00–05:00 — Tomorrow

The desk goes quiet. A new message arrives from Senn:

> “Morning shift starts earlier tomorrow. The market's publishing its new catalogue. Let's not have another evening like this.”

The next incident is a cache stampede. The player recognises a superficially similar symptom, but the source and the appropriate intervention are different.

They also carry forward one consequence from the first shift: the market organiser expects better communication or has developed more confidence in the steward.

The player starts the next shift because they are curious about tomorrow, not because they need to unlock a higher grade.

## 7. Desktop and portrait-phone interaction

One of the most relevant sources: Lucas Pope's [2022 Papers, Please mobile-port postmortem](https://dukope.com/devlogs/papers-please/mobile/). Rather than shrinking his desktop interface, Pope replaced document arrangement with an interaction designed specifically for portrait touchscreens, testing whether the essential gameplay survived removal of original drag-and-drop.

Faultline should adopt the same principle.

![Original design diagram: layouts](diagrams/layouts.svg)

| Desktop                                       | Portrait phone                         |
| --------------------------------------------- | -------------------------------------- |
| Persistent correspondence.                    | Latest meaningful message at the top.  |
| Horizontal live architecture.                 | Vertical live architecture.            |
| Inspect multiple items.                       | Tap a node for details.                |
| Click or drag instruments into curated slots. | Thumb-accessible instrument selection. |

On iPhone, the player should never need to pinch to zoom, aim at tiny connection points or scroll a critical control out of view while an incident progresses. Pause should be available on both platforms. Pressure should arise from the simulation, not fighting the interface.

## 8. A short but ambitious campaign

| Shift                    | Incident               | What changes in the player's understanding                     |
| ------------------------ | ---------------------- | -------------------------------------------------------------- |
| 1. Market Closing        | Retry storm            | Doing more work can make recovery harder                       |
| 2. Listings Open         | Cache stampede         | Fresh information can come at too high a cost                  |
| 3. The Empty Channel     | Zone blackout          | One part of a network can starve everything else               |
| 4. Busy Evening          | Retry storm variant    | Timing and restraint matter                                    |
| 5. Yesterday's Catalogue | Cache stampede variant | Returning an old answer can be better than returning none      |
| 6. Common Hours          | Blackout variant       | The decisions you made earlier shape what people expect of you |

Six shifts should be enough to test whether a compact narrative campaign has value. Target roughly 30–45 minutes for its first complete version rather than artificially expanding it. The last shift exercises everything learned, not five unfamiliar new controls.

## 9. What actually needs new engineering?

| Mechanic                                            | Implementation            |
| --------------------------------------------------- | ------------------------- |
| Retry amplification                                 | Existing engine           |
| Payment backlog and recovery                        | Existing engine           |
| Retry budget and load shedding                      | Existing engine           |
| Cache and blackout behaviour                        | Existing engine           |
| Seeded counterfactual replay                        | Existing engine           |
| New signal-desk presentation                        | Frontend                  |
| Character messages and shift introductions          | Scripted                  |
| Conditional reactions to measured outcomes          | Scripted + state          |
| Relationship continuity across shifts               | Campaign state            |
| Exact individual request histories                  | Verify / extend telemetry |
| Different treatment for different customer classes  | New simulation            |
| Persistent infrastructure damage or investment      | New simulation            |
| Multiple simultaneous interacting failure scenarios | New simulation            |

The public implementation aggregates much of its traffic into flow counts and sampled outcomes. Verify the experimental board's individual tracing capability before extending it.

Relevant implementation files: [retry-storm.ts](https://github.com/yaaf-some/fault-line/blob/main/src/engine/retry-storm.ts), [world.ts](https://github.com/yaaf-some/fault-line/blob/main/src/engine/world.ts), [run.ts](https://github.com/yaaf-some/fault-line/blob/main/src/engine/run.ts).

For the prototype, explicitly avoid simulated customer classes, combined simultaneous failures and a persistent economy.

A few well-written characters whose reactions are conditional on real outcomes are sufficient. We don't need a second simulation engine for the town itself.

## 10. One-week prototype

**Objective:** Establish whether a non-engineer enjoys exercising responsibility over a running system. Not whether we can build beautiful dashboards.

| Day                               | Work                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 — Prove the choices             | Run scripted strategies across seeds. Compare timing, failures and recovery for both mitigation instruments. Establish a credible trade-off before designing its presentation. |
| 2 — Build the instrument          | Adapt the experimental board into a small phone-first signal desk, keeping all moving traffic connected to real simulation telemetry.                                          |
| 3 — Make the first shift playable | Introduce the original cast, request-following, plain-language choices and readable immediate feedback.                                                                        |
| 4 — Build the aftermath           | Add a shift receipt, same-seed counterfactual and conditional character messages.                                                                                              |
| 5 — Give the player a tomorrow    | Add a short second shift. Reuse the retry engine with a different seed and narrative context if integrating the cache-stampede board would jeopardise the prototype.           |
| 6 — Test and polish               | Real iPhone testing, desktop keyboard interaction, deterministic replay tests, performance measurements and existing quality checks.                                           |
| 7 — Blind playtest                | Observe people unfamiliar with systems engineering. Document behaviour and decide whether to continue, revise or abandon the concept.                                          |

No new renderer dependency is necessary to prove this. SVG, Canvas and React are already viable starting points. Keep the prototype isolated from the public production release.

### Blind playtest design

Recruit 16 people without professional infrastructure or software-operations experience. Include people accustomed to indie narrative games and people who rarely play management games. Randomly assign eight to each of two versions.

| Version A                        | Version B                          |
| -------------------------------- | ---------------------------------- |
| Technical Incident Command board | Common Hours                       |
| Same incident and seed           | Same incident and seed             |
| Same available mitigations       | Same available mitigations         |
| Technical context                | Human context and shift continuity |

No explanation beyond asking them to open the game and play naturally.

Measure:

- Time until first independently chosen intervention.
- Whether they recognise why the system stays broken after the initial slowdown ends.
- Whether they understand at least one downside to their intervention.
- Whether they voluntarily start another shift.
- Whether they're interested in counterfactual replay.
- Which moment they remember without prompting the following day.

Do not ask whether they learned about retry storms. Ask what happened, what they decided, and whether they regret anything.

### Go/no-go criteria

Proposed prototype acceptance criteria, not industry-standard benchmarks:

| Metric                                     | Target (Version B) |
| ------------------------------------------ | -----------------: |
| Find a meaningful action within 90 seconds |          6/8 (75%) |
| Explain an actual trade-off                |        5/8 (62.5%) |
| Voluntarily start the next shift           |          6/8 (75%) |

![Original design diagram: playtest](diagrams/playtest.svg)

With a sample this small, observations and interviews matter more than statistical significance.

**Abandon Common Hours** if, after one focused revision, half or fewer of its testers voluntarily begin the second shift and it produces no meaningful improvement over the technical board.

Reconsider the entire systems-management premise if players predominantly enjoy finding out why an incident happened, but consistently dislike making live operational decisions. That would be evidence to pursue Witness instead.

If both modes prove insufficiently engaging, accept that the simulator may be better suited to an extraordinary interactive educational experience than a conventional narrative game.

### Initial study: final recommendation

Faultline should not become _Papers, Please for DevOps_. That would be unnecessarily derivative.

Its opportunity is a game about the **invisible systems that hold everyday life together**.

Most people have experienced a mysteriously failed payment, a delayed order or a service that remains unavailable long after someone claims it has recovered. Few have experienced being the person on the other side of that window.

Faultline can give them that experience.

Keep the excellent engineering beneath the surface. Let curiosity, responsibility, uncertainty and consequences occupy the foreground.

**Make the system real, the people memorable, and the decisions difficult.**

# Part II — The window is the game

_Creative exploration: more exciting worlds governed by the same simulator._

**We don't have to make distributed systems visually interesting. We have to find an interesting world whose behaviour can be governed by distributed systems.**

The existing simulator is fundamentally about demand, congestion, capacity, repetition, delays and cascading failure. None of those concepts inherently belongs to cloud computing.

We could use the simulator as the invisible physics of a fictional world.

## 11. The Night Crossing

![science fiction space station observation window ships traffic concept art](https://hdwallpaperim.com/wp-content/uploads/2017/08/22/423781-futuristic-space-planet-spaceship.jpg)

_Visual reference: [futuristic, Space, Planet, Spaceship HD Wallpapers / Desktop and Mobile Images & Photos](https://hdwallpaperim.com/futuristic-space-planet-spaceship/) — science fiction space station observation window ships traffic concept art. Reference only; not a game asset._

![space station massive orbital ring gate ships concept art](https://pbs.twimg.com/media/G3SQd0VXwAAMp8j.jpg)

_Visual reference: [ArseniXC (@ArsXC) on X](https://x.com/arsxc) — space station massive orbital ring gate ships concept art. Reference only; not a game asset._

You operate a remote transit station connecting distant colonies. Beyond your window, ships are arriving, waiting for clearance and eventually crossing an enormous transit gate.

Tonight, something is wrong.

Ships aren't receiving their authorisations. They keep requesting them. The resulting congestion threatens to bring the crossing to a standstill.

| Existing simulator | Fictional representation                  |
| ------------------ | ----------------------------------------- |
| Checkout request   | Crossing authorisation                    |
| Payment service    | Clearance station                         |
| Retry storm        | Repeated clearance signals                |
| Load shedding      | Temporarily restrict new clearances       |
| Zone blackout      | One relay station goes dark               |
| Cache stampede     | Overloaded navigation information service |

Instead of watching packets, you see ships illuminating their engines, forming stationary convoys, changing their navigation lights and communicating with your station.

**The appeal:** Scale, loneliness, spectacular machinery and the responsibility of operating something larger than yourself.

## 12. The City Beneath

![underground industrial city panoramic concept art](https://www.grainsdsoleil.com/images/les-villes-souterraines-a-decouvrir-absolument.jpg)

_Visual reference: [Les villes souterraines à découvrir absolument - www.grainsdsoleil.com](https://www.grainsdsoleil.com/les-villes-souterraines-a-decouvrir-absolument) — underground industrial city panoramic concept art. Reference only; not a game asset._

![control room overlooking sprawling underground city](https://assets.st-note.com/production/uploads/images/261024398/picture_pc_e59da8481a314e22a0491bdb5b28ae72.png?width=1200)

_Visual reference: [バックアップ重力波(政府編3-3:地下シェルター)｜Asuka](https://note.com/famous_mango6470/n/n20cb72f85525) — control room overlooking sprawling underground city. Reference only; not a game asset._

You are stationed above an immense underground settlement, operating the coordination system that keeps its industrial machinery functioning.

The city is always visible through your window.

When things fail, districts become quiet. Elevators stop moving. Machinery slows. Maintenance crews send increasingly concerned messages.

As you restore operation, entire parts of the city come alive again.

**The appeal:** Watching a miniature world respond to your decisions, combined with the atmosphere of a secluded industrial workplace.

The districts would initially be visual representations of simulator-derived conditions, rather than individually simulated cities.

## 13. The Midnight Archive

![mysterious archive radio listening room retro science fiction](https://gnerdsec.com/assets/posts/images/NumbersStationMain.jpg)

_Visual reference: [Someone Is Broadcasting a Numbers Station Through the Iran War || gNerdSEC Cybersecurity](https://www.gnerdsec.com/blog/numbers-station-iran-war-sigint-military/) — mysterious archive radio listening room retro science fiction. Reference only; not a game asset._

![dark analog radio observatory equipment archive](https://www.radioblvd.com/super%20pro/WMIsmall.jpg)

_Visual reference: [The Incredible Hammarlund Super Pro](https://www.radioblvd.com/hammarlund_super_pro.htm) — dark analog radio observatory equipment archive. Reference only; not a game asset._

A mysterious institution receives transmissions from places that should not exist.

Your job is to receive, verify and process them.

Some transmissions repeat. Others return corrupted information. Occasionally, several systems begin receiving the same impossible message independently.

The simulator still determines congestion and failure, but the narrative presents those events as part of a growing mystery.

The player gradually wonders:

- Why do some messages keep returning?
- What happens to the messages they reject?
- Why is another operator apparently expecting the same failure?
- What is the archive actually collecting?

**The appeal:** Mystery, unease and discovery. Technical anomalies become narrative clues.

Perhaps the most distinctive direction creatively, although it requires stronger writing.

## 14. The Last Observatory

![night astronomical observatory control room windows](https://www.apollothirteen.com/media/optimized/articles/meerkat-mega-laser-hydroxyl-megamaser-8-billion-light-years-hero.webp)

_Visual reference: [Humanity receives mysterious mega-laser from distant galaxy](https://www.apollothirteen.com/article/meerkat-snags-a-megalaser-8-billion-lightyears-away-the-signal-is-real-but-not-a-beacon/) — night astronomical observatory control room windows. Reference only; not a game asset._

![telescope observatory cosmic sky control deck](https://watchthestars.co.uk/images/blog/comet-maps-atacama.webp)

_Visual reference: [Comet MAPS Is Diving Into the Sun This… | WatchTheStars](https://watchthestars.co.uk/blog/_posts/2026-04-comet-maps-sungrazer/) — telescope observatory cosmic sky control deck. Reference only; not a game asset._

You maintain an isolated observation network during an extraordinarily rare astronomical phenomenon.

Scientists elsewhere depend on your station. Incoming observations must be processed before the opportunity passes.

A failure is not simply lost revenue. It might mean losing information that cannot be obtained again.

Your instruments respond to the simulator while the extraordinary phenomenon unfolds outside your window.

**The appeal:** Wonder, urgency, scientific mystery and the satisfaction of making something remarkable possible.

## 15. The Living Machine

![ancient monumental industrial machine interior science fiction](https://www.orionsarm.com/im_store/med_triangle%20interface.jpg)

_Visual reference: [Orion's Arm - Encyclopedia Galactica - Transcension Machine](https://www.orionsarm.com/eg-article/47a538fc3b5fe) — ancient monumental industrial machine interior science fiction. Reference only; not a game asset._

![incredible mechanical gears chambers concept art](https://www.renderhub.com/johny1981/hdri-cyberpunk-indoor-panoramas/hdri-cyberpunk-indoor-panoramas-02.jpg)

_Visual reference: [HDRI Cyberpunk Indoor Panoramas - HDR Image by Johny1981](https://www.renderhub.com/johny1981/hdri-cyberpunk-indoor-panoramas) — incredible mechanical gears chambers concept art. Reference only; not a game asset._

You are the operator of an enormous, ancient machine whose original purpose has been forgotten.

Its mechanisms communicate, request resources and depend on one another. The player's job is to understand its behaviour and keep it functioning.

Each shift reveals another mechanism and another part of its history.

Rather than visually representing computer services, we represent unfamiliar machinery with distinct personalities, sounds and observable behaviours.

**The appeal:** Learning the inner workings of a mysterious object. The simulator becomes something the player gradually understands without ever needing an engineering vocabulary.

## 16. Which direction has the most potential?

Subjective preliminary creative assessment:

| Direction        | Visual potential / 5 | Existing engine fit / 5 | Originality potential / 5 |
| ---------------- | -------------------: | ----------------------: | ------------------------: |
| Night Crossing   |                    5 |                       5 |                         4 |
| City Beneath     |                    5 |                       4 |                         3 |
| Midnight Archive |                    4 |                       4 |                         5 |
| Last Observatory |                    4 |                       5 |                         4 |
| Living Machine   |                    5 |                       4 |                         5 |

![Original design diagram: worlds](diagrams/worlds.svg)

The preference is **The Night Crossing**, with the atmosphere and narrative mystery of **The Midnight Archive**.

But there's something more fundamental to explore.

## 17. The window is the game

![science fiction bridge control workstation panoramic window](https://res.cloudinary.com/jerrick/image/upload/v1742573666/67dd906158290e001d940a9b.jpg)

_Visual reference: [ | Futurism](https://vocal.media/futurism/leviathan-nexus-gigantic-ships-ys705mq) — science fiction bridge control workstation panoramic window. Reference only; not a game asset._

Imagine the interface divided into two interconnected layers:

- **The window:** A living, animated world in which you can see the consequences of your work.
- **The workstation:** A small, tactile collection of instruments that lets you influence it.

The player looks outside, notices something unusual, investigates through their instrument and intervenes. They then look outside again.

No charts are needed to understand that a convoy which had been stationary is finally moving.

Importantly, we shouldn't equate every simulated packet with a spacecraft. A single spacecraft might generate several repeated authorisation requests, exactly as the existing checkout simulator does. The external world reflects those outcomes without pretending to simulate physics the engine doesn't actually model.

This allows us to make a considerably more ambitious game while preserving the engineering we've already done.

**Papers, Please makes a passport matter because someone is standing on the other side of the window. Faultline needs its own equivalent of that person.**

Explore three original concept-art studies before committing to a setting or writing a campaign. These ideas are deliberately exploratory; none requires us to discard or rewrite the core simulator.

# Part III — Night Crossing: the pressure beyond the glass

_Owner-proposed narrative direction, added January 2, 2027. This is the current creative candidate; no final plot, cast or implementation is approved._

## 18. The growing fracture

The station is not simply dealing with another outage. Over successive shifts, tension grows among the approaching ships and everyone entering the crossing. The traffic tells only part of the story.

Perhaps a refugee crisis is gathering; perhaps something more calculated is unfolding under its cover. Some ships are innocent, others may conceal malicious intentions. The operator is at the centre of increasingly conflicting accounts and obligations. The background pressure gradually becomes a crisis that threatens the station and its people.

**The dramatic promise:** Save the station and protect people before this conflict overwhelms them. Make decisions that demand compromises, attachment and, potentially, betrayal.

This is not a premise in which displaced people are inherently a threat. People seeking safety, opportunists, organised adversaries and well-intentioned crews should have distinct, specific motivations. Congestion or unusual technical behaviour alone is not proof of malicious intention; the player must encounter independent evidence and face uncertainty.

### Design proposal — not settled canon

The game begins with a routine shift. Crew members appear by name through communications, windows, and recurring ship silhouettes. At first, their troubles are logistical. Over several shifts, arrivals outpace the station's ability to process them, reports contradict one another, and messages hint at problems beyond the gate.

The player forms attachments before being asked to make consequential choices. A captain who once helped may later ask for an exception. A ship whose account seems unreliable might carry people who genuinely need help. A trusted colleague may recommend a restriction for reasonable but incomplete reasons.

Choices are not a binary good/evil meter:

- Keep the crossing open and risk capacity exhaustion, or impose restrictions knowing legitimate travellers may be delayed or refused.
- Trust a previously reliable crew's request, or demand independent corroboration and lose time.
- Honour a promise to a particular person, or follow a consistent policy that protects the wider station.
- Share a warning under uncertainty, or withhold it until there is stronger evidence.
- Revisit a decision in light of new information, potentially disappointing someone who relied on it.

**Critical distinction:** The global retry budget and load shedding choices can use the current simulator. Selective treatment of ships, identities, competing factions, deceit, resource constraints, relationships, and actual gate passage outcomes need explicit authored campaign logic, request identity telemetry, or new simulation depending on scope. Never silently invent engine consequences; distinguish authored reactions from computed outcomes.

### Four-act campaign hypothesis

| Act               | Through the window                                                                  | At the desk                                                                     | Narrative question                            |
| ----------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------- |
| I — Routine       | A handful of ships wait beside a beautiful transit gate.                            | Observe, learn to follow one clearance, manage a genuine retry storm.           | Who is waiting?                               |
| II — Unease       | Convoys grow; familiar vessels return under different circumstances.                | Diagnose cache or clearance pressure; weigh reliable information against speed. | Why is everyone arriving now?                 |
| III — Fracture    | The station feels squeezed between competing demands; one relay goes dark.          | Preserve limited capacity; choose between defensible restrictions and openness. | Whose account can be trusted?                 |
| IV — The crossing | A visibly strained station and waiting ships embody earlier promises and decisions. | Combine established techniques and decide what compromise to accept.            | What did you save, and whom did you let down? |

Exact setting, political causes, ship origins, final revelation, cast and endings remain open. Avoid writing the entire campaign before validating the live workstation loop. The intent is mounting tension and morally credible choices, not a cheap twist or an accusation mechanic based on appearance.

### The first slice for Night Crossing

Adapt the Common Hours prototype test rather than discarding it:

- The window shows a real arrival, wait, retry and clearance outcome as perceived by the player.
- The first named ship creates a human commitment; follow one request through its delay, repetition and possible completion.
- Introduce two real engine interventions in plain language, with measurable downsides.
- The backlog outlasts the original fault. Show this through real waiting/clearance outcomes and the physical instruments.
- End with a receipt, a conditional relationship beat, and one understated sign that the station's next shift will not be routine.
- Reuse the blind-test comparison and go/no-go criteria from Part I; use the technical board as the control, and Night Crossing as the narrative-world alternative.

### Codex next action

No rewrite of the deterministic engine or production release is authorised by this dossier. Read issue #12 and AGENTS.md, verify branches and the latest experimental board locally, resolve the scoring caveats and trace fidelity, and prepare three original Night Crossing concept studies showing **the window and instruments together**. Select a single approach after owner review. Prototype the one retry-storm shift, prioritising trustworthy visual outcomes and portrait-phone operation. Add a second beat of authored tension only once the first loop works. Show the owner's story direction to the next design/implementation session before committing to interface or world design.

---

## Handoff notes

[First-shift design, concept studies and engine evidence](night-crossing/README.md).

[Open the styled HTML dossier](dossier.html) (download and open in a browser; GitHub does not render arbitrary HTML as a webpage). [Visual reference manifest](visual-references.json).

This is a reconstructed design dossier, not a verbatim transcript. It preserves the available research, design directions, tables, scenarios, diagrams, storyboard, sources, prototype and latest owner premise. Dynamically selected chat images could not be exported exactly; reference searches have been re-resolved to linked examples. External images can change or become unavailable; they are for visual research only and are not cleared or committed as game assets. All new diagram files are original design aids. No game implementation is changed.

**Codex:** read this dossier before changing the game. Start from the Night Crossing hypothesis, retain deterministic physics, and test the first playable shift with non-engineers before growing the campaign or adding engineering work. Do not turn the story into a fixed diagnosis of any real-world group.
