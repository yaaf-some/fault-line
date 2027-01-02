import type { RetryEvent } from "../engine/retry-storm";
import { SECOND } from "../engine/scheduler";
import { clearanceOutcome, type Shift } from "./shift";

function describe(event: RetryEvent): string {
  switch (event.kind) {
    case "arrived":
      return "Clearance received";
    case "answered":
      return "Clearance answered";
    case "failed":
      return "Clearance closed without an answer";
    case "checkout-refused":
      return "Intake queue was full";
    case "dispatched":
      return `Attempt ${event.attempt} sent`;
    case "queued":
      return `Attempt ${event.attempt} waiting at the relay`;
    case "started":
      return `Relay started attempt ${event.attempt}`;
    case "timed-out":
      return `Attempt ${event.attempt} timed out at the desk`;
    case "repeat-scheduled":
      return `Attempt ${event.attempt} scheduled`;
    case "finished-upstream":
      return event.late
        ? `Relay finished attempt ${event.attempt} after its timeout`
        : `Relay finished attempt ${event.attempt}`;
    case "refused":
      if (event.reason === "overflow")
        return `Overflow cap refused attempt ${event.attempt}`;
      if (event.reason === "breaker")
        return `Circuit breaker refused attempt ${event.attempt}`;
      return `Relay queue was full for attempt ${event.attempt}`;
    case "repeat-stopped":
      return event.reason === "retry-budget"
        ? "Repeat allowance used up"
        : "Attempt limit reached";
  }
}

function Submission({ title, events }: { title: string; events: readonly RetryEvent[] }) {
  return (
    <div className="nc-submission">
      <h3>
        {title} <span className="nc-submission-status">{clearanceOutcome(events)}</span>
      </h3>
      {events.length ? (
        <ol>
          {events.map((event) => (
            <li
              key={`${event.atUs}-${event.kind}-${"attempt" in event ? event.attempt : 0}`}
            >
              <time>{(event.atUs / SECOND).toFixed(2)} s</time>
              {describe(event)}
            </li>
          ))}
        </ol>
      ) : (
        <p>Waiting for this submission.</p>
      )}
    </div>
  );
}

export function Trace({ shift, control }: { shift: Shift; control: boolean }) {
  const active = shift.second.length ? shift.second : shift.first;
  return (
    <details className="nc-trace">
      <summary>
        <span>{control ? "Follow request" : "Follow clearance"}</span>
        <span className="nc-trace-status">{clearanceOutcome(active)}</span>
      </summary>
      <div className="nc-trace-body">
        <Submission title="First submission" events={shift.first} />
        <Submission title="Resubmission" events={shift.second} />
      </div>
    </details>
  );
}
