import { useEffect, useState } from "react";
import crossing from "./art/crossing.webp";
import kestrel from "./art/kestrel.webp";
import { POLICY_LABEL, Receipt } from "./Receipt";
import {
  clearanceOutcome,
  type Policy,
  SHIFT_CUE_TICK,
  SHIFT_TICKS,
  Shift,
} from "./shift";
import { Trace } from "./Trace";
import "./night-crossing.css";

const choices: { id: Policy; detail: string }[] = [
  { id: "budget", detail: "Keep first attempts flowing. Some callers lose another try." },
  {
    id: "shed",
    detail: "Protect the relay. Calls above the cap are refused immediately.",
  },
  { id: "open", detail: "Accept incoming calls under the current relay rules." },
];

function radio(shift: Shift, control: boolean) {
  if (control) {
    if (shift.run.world.fault)
      return "Relay slowed. Observe how many attempts the first request sends.";
    if (shift.second.length)
      return "The client submitted a new request. The trace records its result.";
    if (shift.relayRestored)
      return "Relay speed restored. Check the backlog and send a status update.";
    return "The relay is accepting requests. Follow the test request and monitor the queue.";
  }
  if (shift.second.length) {
    if (clearanceOutcome(shift.second) === "Cleared")
      return "Kestrel has a clearance. Taking the lane now.";
    if (clearanceOutcome(shift.second) === "Unanswered")
      return "We're still at Six. I'll tell the crew to stand down.";
    return "Kestrel again. I've sent a fresh clearance. We'll hold here for an answer.";
  }
  if (shift.run.world.fault)
    return "I'm hearing our clearance come back around. Should I keep the crew up?";
  if (shift.relayRestored)
    return "The relay sounds better from here. Can you tell us what’s still waiting?";
  return "Kestrel holding at Six. Tell me when the relay answers? I've got six people on their feet for this.";
}

export default function NightCrossing() {
  const params = new URLSearchParams(window.location.search);
  const control = params.get("mode") === "control";
  const [initial] = useState(() => Shift.review(window.location.hash));
  const [shift, setShift] = useState(() => initial ?? new Shift());
  const [playing, setPlaying] = useState(false);
  const [decision, setDecision] = useState(false);
  const [invalid, setInvalid] = useState(!!window.location.hash && !initial);
  const [, setRevision] = useState(0);
  const done = shift.run.over;
  const tick = shift.run.tick;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = control
      ? "Relay pressure drill | Faultline"
      : "Night Crossing | Faultline";
    return () => {
      document.title = previousTitle;
    };
  }, [control]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let owed = 0;
    const loop = (now: number) => {
      owed += Math.min(now - last, 250);
      last = now;
      const ticks = Math.floor(owed / 100);
      if (ticks > 0) {
        const before = shift.run.tick;
        const untilCue = before < SHIFT_CUE_TICK ? SHIFT_CUE_TICK - before : Infinity;
        shift.step(Math.min(ticks, untilCue));
        owed -= ticks * 100;
        setRevision((value) => value + 1);
        if (shift.run.tick === SHIFT_CUE_TICK) {
          setDecision(true);
          setPlaying(false);
          return;
        }
        if (shift.run.over) {
          setPlaying(false);
          return;
        }
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, shift]);

  useEffect(() => {
    if (done && shift !== initial) document.getElementById("nc-receipt-title")?.focus();
  }, [done, initial, shift]);

  const redraw = () => setRevision((value) => value + 1);
  const choose = (policy: Policy) => {
    shift.setPolicy(policy);
    redraw();
    if (decision) {
      setDecision(false);
      setPlaying(true);
    }
  };
  const restart = () => {
    const url = new URL(window.location.href);
    url.hash = "";
    window.history.replaceState(null, "", url);
    setShift(new Shift());
    setDecision(false);
    setInvalid(false);
    setPlaying(false);
    window.scrollTo(0, 0);
    document.getElementById("nc-title")?.focus();
  };
  const relay = shift.run.world.fault
    ? "Relay slowed"
    : shift.relayRestored
      ? "Relay speed restored"
      : "Relay online";
  const clearance = clearanceOutcome(shift.second);
  const ship = clearance === "Cleared" ? "Cleared to cross" : "Holding at Marker Six";
  const visibleQueue = Math.min(shift.waiting / 1_500, 1);
  const title = control ? "Relay pressure drill" : "Hold at Marker Six";

  return (
    <main className="nc">
      <header className="nc-header">
        <a className="nc-home" href={import.meta.env.BASE_URL}>
          Faultline
        </a>
        <span className="nc-header-divider" aria-hidden="true" />
        <p>{control ? "Incident Command" : "Night Crossing"}</p>
        <time className="nc-header-time" dateTime={`PT${Math.floor(tick / 10)}S`}>
          {Math.floor(tick / 10)
            .toString()
            .padStart(2, "0")}{" "}
          / 60 s
        </time>
      </header>
      <div className="nc-content">
        <div className="nc-heading" data-live={!done && (playing || tick > 0)}>
          <div>
            <p className="nc-label">First shift</p>
            <h1 id="nc-title" tabIndex={-1}>
              {title}
            </h1>
          </div>
          {!done && (
            <button
              type="button"
              id="nc-play"
              className="nc-button nc-primary"
              onClick={() => {
                if (playing) setPlaying(false);
                else {
                  setDecision(false);
                  setPlaying(true);
                }
              }}
            >
              {playing ? "Pause" : tick > 0 ? "Resume shift" : "Begin shift"}
            </button>
          )}
        </div>
        {invalid && (
          <p className="nc-warning" role="status">
            This receipt link is invalid or uses an earlier version. You can start a new
            shift.
          </p>
        )}
        <div className="nc-workstation">
          <div className="nc-window-and-trace">
            <section aria-label={control ? "Relay board" : "Observation window"}>
              <div className={`nc-window${control ? " nc-control" : ""}`}>
                {control ? (
                  <div className="nc-control-board">
                    <span className="nc-control-node">Client</span>
                    <span aria-hidden="true">↓</span>
                    <span className="nc-control-node">Clearance desk</span>
                    <span aria-hidden="true">↓</span>
                    <span className="nc-control-node">Relay</span>
                  </div>
                ) : (
                  <>
                    <img className="nc-crossing" src={crossing} alt="" />
                    <img
                      className="nc-kestrel"
                      src={kestrel}
                      alt=""
                      data-cleared={clearance === "Cleared"}
                    />
                  </>
                )}
                <div className="nc-window-top">
                  <span>{control ? "Request path" : "Viewing port 06"}</span>
                  <span className="nc-relay-state" data-alert={shift.run.world.fault}>
                    <i aria-hidden="true" />
                    {relay}
                  </span>
                </div>
                <div className="nc-window-bottom">
                  <strong>{control ? "Client request" : "Kestrel"}</strong>
                  <span>{control ? clearance : ship}</span>
                </div>
              </div>
            </section>
            <Trace shift={shift} control={control} />
          </div>
          <section className="nc-desk" aria-labelledby="nc-desk-title">
            <div className="nc-radio">
              <p className="nc-label">
                {control ? "Dispatch" : "Incoming · Captain Iona Vale"}
              </p>
              <p className="nc-message">{radio(shift, control)}</p>
              {!done &&
                (shift.relayRestored ? (
                  <button
                    type="button"
                    className="nc-text-button"
                    disabled={shift.updatedAt !== null}
                    onClick={() => {
                      shift.sendUpdate();
                      redraw();
                    }}
                  >
                    {shift.updatedAt === null ? "Send update" : "Update sent"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="nc-text-button"
                    disabled={shift.promisedAt !== null}
                    onClick={() => {
                      shift.promise();
                      redraw();
                    }}
                  >
                    {shift.promisedAt === null ? "Promise an update" : "Update promised"}
                  </button>
                ))}
            </div>
            <div className="nc-instrument">
              <div className="nc-instrument-title">
                <h2 id="nc-desk-title">Clearance relay</h2>
                <span className="nc-label">Simulated</span>
              </div>
              <div className="nc-queue">
                <div className="nc-queue-reading">
                  <strong>{shift.waiting.toLocaleString()}</strong>
                  <span>in queue</span>
                </div>
                <div className="nc-meter" aria-hidden="true">
                  <span style={{ width: `${visibleQueue * 100}%` }} />
                </div>
                <p className="nc-readout" role="status">
                  {decision
                    ? "A clearance has repeated. Choose a policy or resume with the relay open."
                    : shift.relayRestored && shift.backlog
                      ? "Clearances still waiting after the slowdown."
                      : relay}
                </p>
              </div>
              <div className="nc-counts">
                <span>
                  <strong>{shift.repeats.toLocaleString()}</strong> repeats sent
                </span>
                <span>
                  <strong>{shift.refused.toLocaleString()}</strong> cap refusals
                </span>
              </div>
              <fieldset className="nc-policies">
                <legend className="sr-only">Relay policy</legend>
                {choices.map(({ id, detail }) => (
                  <button
                    type="button"
                    key={id}
                    className="nc-policy"
                    aria-pressed={shift.policy === id}
                    disabled={tick < SHIFT_CUE_TICK || done}
                    onClick={() => choose(id)}
                  >
                    <span>
                      <span className="nc-policy-lamp" aria-hidden="true" />
                      {POLICY_LABEL[id]}
                    </span>
                    <small>{detail}</small>
                  </button>
                ))}
              </fieldset>
            </div>
          </section>
        </div>
        <progress
          className="nc-progress"
          aria-label="Shift progress"
          value={tick}
          max={SHIFT_TICKS}
        />
        {done && <Receipt shift={shift} control={control} onRestart={restart} />}
      </div>
    </main>
  );
}
