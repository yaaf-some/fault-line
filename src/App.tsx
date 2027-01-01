import { useCallback, useEffect, useRef, useState } from "react";
import { copy, DecisionRecord, ModelCard, Scorecard } from "./components/Dialogs";
import { Dock, Fixes } from "./components/Fixes";
import { RealOutage } from "./components/RealOutage";
import { Screen } from "./components/Screen";
import { Slider } from "./components/Slider";
import { Topology, useMedia } from "./components/Topology";
import {
  type Action,
  type Mode,
  Run,
  served,
  TICKS_PER_SECOND,
  TIMED_SECONDS,
} from "./engine/run";
import { type Fix, SCENARIO_IDS, SCENARIOS, type ScenarioId } from "./engine/scenarios";
import { INCIDENTS } from "./incidents";
import { restore, type Speed, useRun } from "./run/useRun";
import { TAGLINE, TITLE } from "./title";
import type { Instrument } from "./utils/audio";
import { decode, encode, LONGEST } from "./utils/share";

const SEED = 1;
const REPO = "https://github.com/yaaf-some/fault-line";

// The first visit opens on an outage: payments slow down, recover, and the system stays down.
const OPENING: Action[] = [
  { tick: 20, type: "fault", on: true },
  { tick: 220, type: "fault", on: false },
];

type Start = { run: Run; playing: boolean; notice: string };

function fromAddress(hash: string): Start {
  const fresh = (notice: string): Start => ({
    run: new Run("retry-storm", "sandbox", SEED, OPENING),
    playing: true,
    notice,
  });
  if (!hash.includes("s=") && !hash.includes("v=")) return fresh("");
  const decoded = decode(hash);
  if ("problem" in decoded) {
    return fresh(
      decoded.problem === "old-engine"
        ? "That link was made with an older version of the simulation, so it would not replay the same. Here is a fresh run."
        : "That link could not be read. Here is a fresh run.",
    );
  }
  return { run: restore(decoded.run), playing: false, notice: "" };
}

type Status = { text: string; tone: "ok" | "warn" | "bad" };

/** The headline for the run as it stood at sample `at`. */
function status(run: Run, at: number): Status {
  const sample = run.samples[at];
  if (run.mode === "timed" && run.tick === 0) {
    return { text: "Pick your fixes, then start the clock.", tone: "ok" };
  }
  if (!sample) return { text: "Starting.", tone: "ok" };
  const share = served(sample);
  const slow = sample.p99 !== null && sample.p99 > run.scenario.targets.p99;
  const { armed } = run.scenario.fault;
  if (sample.fault) {
    if (share < 0.9) return { text: `${armed}. Requests are failing.`, tone: "bad" };
    if (slow) return { text: `${armed}. Up, but slow.`, tone: "warn" };
    return { text: `${armed}. Holding.`, tone: "ok" };
  }
  const faulted = run.samples.slice(0, at + 1).some((s) => s.fault);
  if (share < 0.8) {
    return faulted
      ? { text: "The fault is over. You're still down.", tone: "bad" }
      : { text: "Too much traffic. Requests are failing.", tone: "bad" };
  }
  if (share < 0.95) return { text: "Some requests are failing.", tone: "warn" };
  if (slow) return { text: "Up, but slow.", tone: "warn" };
  return { text: faulted ? "Recovered." : "All healthy.", tone: "ok" };
}

function clock(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function App() {
  const [start] = useState(() => fromAddress(window.location.hash));
  const sim = useRun(() => start);
  const { run, replace, playing, setPlaying } = sim;
  const [notice, setNotice] = useState(start.notice);
  const [cursor, setCursor] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"record" | "model" | null>(null);
  const [scored, setScored] = useState<Run | null>(null);
  const [shared, setShared] = useState("");
  const [sound, setSound] = useState(false);
  const instrument = useRef<Instrument | null>(null);
  const narrow = useMedia("(max-width: 899px)");
  const { scenario, world, mode } = run;
  const timed = mode === "timed";
  const samples = run.samples.length;
  // Looking back moves the headline and the clock with the chart.
  const past = cursor !== null && cursor < samples - 1;
  const at = past ? cursor : samples - 1;
  const now = status(run, at);
  const live = status(run, samples - 1);
  const sample = run.samples[at];
  const seconds = past ? (sample?.second ?? 0) : run.seconds;

  const load = useCallback(
    (next: Run, play: boolean) => {
      setCursor(null);
      setShared("");
      setScored(null);
      replace(next, play);
    },
    [replace],
  );

  const open = (id: ScenarioId, as: Mode) => {
    setNotice("");
    window.history.replaceState(null, "", window.location.pathname);
    load(new Run(id, as, SEED), as === "sandbox");
  };

  useEffect(() => {
    const follow = () => {
      const next = fromAddress(window.location.hash);
      setNotice(next.notice);
      load(next.run, next.playing);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [load]);

  useEffect(() => {
    const heard = instrument.current;
    const sample = run.samples[samples - 1];
    if (!heard || !sound) return;
    if (!playing || !sample) return heard.hush();
    heard.hear({
      ok: sample.ok,
      retries: Math.max(0, sample.attempts - sample.offered),
      down: served(sample) < 0.6,
    });
  }, [run, samples, playing, sound]);

  useEffect(() => () => instrument.current?.close(), []);

  const toggleSound = async () => {
    if (sound) {
      instrument.current?.hush();
      return setSound(false);
    }
    const { Instrument } = await import("./utils/audio");
    instrument.current ??= new Instrument();
    setSound(true);
  };

  const click = () => sound && instrument.current?.click();
  const toggleFix = (fix: Fix) => {
    click();
    sim.act({ type: "fix", id: fix.id, on: !world.fixes.has(fix.id) });
  };
  const dial = (fix: Fix, value: number) => sim.act({ type: "dial", id: fix.id, value });
  const fault = () => {
    click();
    sim.act({ type: "fault", on: !world.fault });
  };

  const share = async () => {
    const hash = encode({
      id: run.id,
      mode,
      seed: run.seed,
      tick: run.tick,
      actions: [...run.actions, ...run.pending],
    });
    if ("problem" in decode(hash)) {
      return setShared("This run has too many changes to fit in a link.");
    }
    window.history.replaceState(null, "", `#${hash}`);
    setShared(
      (await copy(window.location.href))
        ? "Link copied."
        : "The link is in the address bar.",
    );
  };

  const rewind = (to: number) => {
    const tick = Math.round((run.samples[to]?.second ?? 0) * TICKS_PER_SECOND);
    // Going back drops your own later changes. The fault and the traffic happen again.
    const actions = [...run.actions, ...run.pending].filter(
      (a) => a.tick < tick || a.type === "fault" || a.type === "load",
    );
    load(restore({ id: run.id, mode, seed: run.seed, tick, actions }), false);
  };

  const showScore = run.over && scored !== run && !sheet;

  const faultButton = !timed && (
    <div className="guard">
      <button type="button" className="fault" aria-pressed={world.fault} onClick={fault}>
        {world.fault
          ? `Stop: ${scenario.fault.armed.toLowerCase()}`
          : scenario.fault.button}
      </button>
    </div>
  );

  const playButton =
    timed && run.tick === 0 && !playing ? (
      <button
        type="button"
        className="key-button primary"
        onClick={() => setPlaying(true)}
      >
        Start the clock
      </button>
    ) : (
      <button
        type="button"
        className="key-button"
        disabled={sim.finished}
        onClick={() => {
          setCursor(null);
          setPlaying(!playing);
        }}
      >
        {playing ? "Pause" : "Play"}
      </button>
    );

  return (
    <div className="chassis">
      <header className="masthead">
        <div>
          <h1>{TITLE}</h1>
          <p className="muted">{TAGLINE}</p>
        </div>
        <button
          type="button"
          className="key-button"
          aria-pressed={sound}
          onClick={toggleSound}
        >
          Sound {sound ? "on" : "off"}
        </button>
        <button type="button" className="key-button" onClick={() => setSheet("model")}>
          How it works
        </button>
      </header>

      <div className="selectors">
        <fieldset className="segmented scenarios">
          <legend className="sr-only">Scenario</legend>
          {SCENARIO_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={run.id === id}
              onClick={() => open(id, mode)}
            >
              <span className="number">{SCENARIOS[id].number}</span> {SCENARIOS[id].name}
            </button>
          ))}
        </fieldset>
        <fieldset className="segmented">
          <legend className="sr-only">Mode</legend>
          <button
            type="button"
            aria-pressed={!timed}
            onClick={() => open(run.id, "sandbox")}
          >
            Sandbox
          </button>
          <button
            type="button"
            aria-pressed={timed}
            onClick={() => open(run.id, "timed")}
          >
            {TIMED_SECONDS}-second challenge
          </button>
        </fieldset>
      </div>

      {notice && (
        <p className="notice" role="alert">
          {notice}
        </p>
      )}

      <main className="bench">
        <div className="instrument">
          <div className={`status tone-${now.tone}`}>
            <h2 aria-live="polite">{now.text}</h2>
            <span className="time">
              {timed ? `${clock(TIMED_SECONDS - seconds)} left` : clock(seconds)}
            </span>
          </div>
          {/* Hidden, not removed, while looking back: nothing under the finger may move. */}
          {live.tone === "bad" && world.fixes.size === 0 && (
            <p className={past ? "hint away" : "hint"}>Try turning on a fix.</p>
          )}
          <Screen run={run} ghost={sim.ghost} cursor={cursor} />
          <p className="caveat">
            <strong>Simulation, invented prices.</strong> {scenario.unproven}
          </p>
          <Topology run={run} playing={playing} past={past} />
          <div className="tape">
            <label className="look">
              Look back
              <input
                type="range"
                aria-label="Look back in time"
                aria-valuetext={clock(sample?.second ?? run.seconds)}
                min={0}
                max={Math.max(0, samples - 1)}
                value={Math.max(0, at)}
                disabled={samples < 2}
                onChange={(event) => {
                  setPlaying(false);
                  setCursor(Number(event.target.value));
                }}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={sim.compare}
                onChange={(event) => sim.setCompare(event.target.checked)}
              />
              Compare with no fixes
            </label>
            {!timed && (
              <button
                type="button"
                className={past ? "key-button rewind" : "key-button rewind away"}
                onClick={() => past && rewind(cursor)}
              >
                Rewind to {clock(sample?.second ?? 0)}
              </button>
            )}
          </div>
          <div className="transport">
            {!(narrow && timed) && playButton}
            <fieldset className="segmented speeds">
              <legend className="sr-only">Speed</legend>
              {([1, 2, 4] as Speed[]).map((speed) => (
                <button
                  key={speed}
                  type="button"
                  aria-pressed={sim.speed === speed}
                  onClick={() => sim.setSpeed(speed)}
                >
                  {speed}×
                </button>
              ))}
            </fieldset>
            <button
              type="button"
              className="key-button"
              onClick={() => open(run.id, mode)}
            >
              Restart
            </button>
            {run.over && (
              <button
                type="button"
                className="key-button"
                onClick={() => setScored(null)}
              >
                Scorecard
              </button>
            )}
            {!narrow && faultButton}
            {!timed && (
              <Slider
                dial={scenario.load}
                value={world.load}
                onCommit={(value) => sim.act({ type: "load", value })}
              />
            )}
          </div>
          {run.tick >= LONGEST && (
            <p className="notice">This run is ten minutes long. Restart to carry on.</p>
          )}
          <RealOutage key={run.id} incident={INCIDENTS[run.id]} />
        </div>

        <section className="slots" aria-labelledby="fixes-title">
          <h2 id="fixes-title">Fixes</h2>
          <p className="muted">
            Goal: p99 under {scenario.targets.p99} ms, fewer than{" "}
            {scenario.targets.budget.toLocaleString("en-US")} failed requests, at most $
            {scenario.targets.cost}/hr. Top grade: at most{" "}
            {scenario.targets.ace.toLocaleString("en-US")} failed.
          </p>
          <Fixes run={run} locked={run.over} onToggle={toggleFix} onDial={dial} />
          <div className="exports">
            <button
              type="button"
              className="key-button"
              onClick={() => setSheet("record")}
            >
              Write decision record
            </button>
            <button type="button" className="key-button" onClick={share}>
              Copy link to this run
            </button>
            <span role="status">{shared}</span>
          </div>
        </section>
      </main>

      <footer data-commit={__COMMIT__}>
        build {__COMMIT__.slice(0, 7)} · <a href={REPO}>source</a> ·{" "}
        <a href={`${REPO}/blob/main/docs/releases.md`}>how this ships</a>
      </footer>

      {narrow && (
        <nav className="dock" aria-label="Quick controls">
          {/* The headline again, for when it has scrolled away. */}
          <p className={`dock-status tone-${now.tone}`} aria-hidden="true">
            <span className="dot" />
            <span>{now.text}</span>
            {sample && <strong>{Math.round(served(sample) * 100)}% served</strong>}
          </p>
          <Dock run={run} locked={run.over} onToggle={toggleFix} />
          {faultButton}
          {timed && playButton}
        </nav>
      )}

      {sheet === "record" && <DecisionRecord run={run} onClose={() => setSheet(null)} />}
      {sheet === "model" && <ModelCard onClose={() => setSheet(null)} />}
      {showScore && (
        <Scorecard
          run={run}
          shared={shared}
          onClose={() => setScored(run)}
          onRetry={() => open(run.id, "timed")}
          onShare={share}
          onRecord={() => {
            setScored(run);
            setSheet("record");
          }}
        />
      )}
    </div>
  );
}
